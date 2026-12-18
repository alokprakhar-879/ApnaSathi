import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import {
  calculatePriceBreakdown,
  encodeGeohash,
  getSearchGeohashCells,
  haversineDistanceKm,
  projectHealthForVolunteer,
  type Booking,
  type CompleteVisitSchema,
  type CreateBookingSchema,
  type VolunteerProfile,
  type VolunteerSharedHealthSummary,
} from '@apno-saath/core';
import type { z } from 'zod';
import { AppError, generateArrivalOtp, generateId, hashOtp, verifyOtpHash } from '../lib/crypto.js';
import type { GoogleMapsClient } from '../lib/google-maps.js';
import type { NotificationDispatcher } from '../lib/notifications.js';
import type { ApnoSaathStore } from '../repo/store.js';

export interface DispatchWorkflowStarter {
  startBookingDispatch(bookingId: string, waveTimeoutSeconds: number): Promise<void>;
}

export class StepFunctionsDispatchStarter implements DispatchWorkflowStarter {
  private readonly sfn = new SFNClient({ region: process.env.AWS_REGION ?? 'ap-south-1' });

  async startBookingDispatch(bookingId: string, waveTimeoutSeconds: number): Promise<void> {
    const arn = process.env.DISPATCH_STATE_MACHINE_ARN;
    if (!arn) return;
    await this.sfn.send(
      new StartExecutionCommand({
        stateMachineArn: arn,
        name: `dispatch-${bookingId}-${Date.now()}`,
        input: JSON.stringify({ bookingId, waveIndex: 0, waveTimeoutSeconds }),
      })
    );
  }
}

export interface DispatchOfferSummary {
  bookingId: string;
  waveIndex: number;
  radiusKm: number;
  offeredVolunteerIds: string[];
}

export class DispatchService {
  private readonly otpPepper = process.env.OTP_PEPPER ?? 'apno-saath-dev-otp-pepper';

  constructor(
    private readonly store: ApnoSaathStore,
    private readonly maps: GoogleMapsClient,
    private readonly notifications: NotificationDispatcher,
    private readonly workflowStarter: DispatchWorkflowStarter
  ) {}

  async createBooking(
    clientUserId: string,
    input: z.infer<typeof CreateBookingSchema>
  ): Promise<{ booking: Booking; initialDispatch?: DispatchOfferSummary }> {
    const nowIso = new Date().toISOString();
    const candidateId = generateId('bk');

    if (input.idempotencyKey) {
      const existingId = await this.store.acquireIdempotencyKey(
        clientUserId,
        input.idempotencyKey,
        candidateId
      );
      if (existingId) {
        const existing = await this.store.getBooking(existingId);
        if (existing) {
          return { booking: existing };
        }
      }
    }

    const zone = await this.store.getZoneConfig(input.countryCode, input.zoneId);
    const pickupCoords =
      input.pickup.lat !== 0 && input.pickup.lng !== 0
        ? { lat: input.pickup.lat, lng: input.pickup.lng }
        : (await this.maps.geocodeAddress(input.pickup.addressLine, input.countryCode)) ?? zone.center;

    let distanceKm = 0;
    if (input.destination) {
      distanceKm = haversineDistanceKm(pickupCoords, {
        lat: input.destination.lat,
        lng: input.destination.lng,
      });
    }

    const pricingEstimate = calculatePriceBreakdown({
      zone,
      serviceType: input.serviceType,
      durationMinutes: input.estimatedDurationMinutes,
      distanceKm,
    });

    const otpPlain = generateArrivalOtp();
    const arrivalOtpHash = hashOtp(otpPlain, candidateId, this.otpPepper);
    const scheduledFor = input.isScheduled && input.scheduledFor ? input.scheduledFor : nowIso;

    const booking: Booking = {
      bookingId: candidateId,
      clientUserId,
      elderId: input.elderId ?? clientUserId,
      elderName: input.elderName,
      bookingMode: input.bookingMode,
      countryCode: input.countryCode,
      zoneId: input.zoneId,
      serviceType: input.serviceType,
      reasonForVisit: input.reasonForVisit,
      isScheduled: input.isScheduled,
      scheduledFor,
      estimatedDurationMinutes: input.estimatedDurationMinutes,
      pickup: {
        ...input.pickup,
        lat: pickupCoords.lat,
        lng: pickupCoords.lng,
        geohash: encodeGeohash(pickupCoords.lat, pickupCoords.lng, 5),
      },
      destination: input.destination
        ? {
            ...input.destination,
            geohash: encodeGeohash(input.destination.lat, input.destination.lng, 5),
          }
        : undefined,
      notes: input.notes,
      status: 'SEARCHING',
      searchWave: 0,
      searchRadiusKm: zone.dispatchRadiiKm[0] ?? 3,
      arrivalOtpPlain: otpPlain,
      arrivalOtpHash,
      pricingEstimate,
      expenses: [],
      paymentMethod: input.paymentMethod,
      paymentStatus: 'PENDING',
      timeline: [
        {
          status: 'SEARCHING',
          timestamp: nowIso,
          actorId: clientUserId,
          actorRole: input.bookingMode === 'family' ? 'family' : 'client',
          note: 'Booking created and sent to nearby verified volunteers',
        },
      ],
      version: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await this.store.putBooking(booking);

    // Immediate dispatch for "now" bookings or scheduled bookings already inside lead window
    const leadCutoff = Date.now() + zone.scheduledDispatchLeadMinutes * 60 * 1000;
    const isDueNow = !booking.isScheduled || new Date(booking.scheduledFor).getTime() <= leadCutoff;

    let initialDispatch: DispatchOfferSummary | undefined;
    if (isDueNow) {
      initialDispatch = await this.runDispatchWave(booking.bookingId, 0);
      await this.workflowStarter.startBookingDispatch(booking.bookingId, zone.waveTimeoutSeconds);
    }

    return { booking, initialDispatch };
  }

  /**
   * Queries geohash cells, computes Google Routes API ETAs on shortlisted candidates,
   * and broadcasts the request to ALL eligible volunteers simultaneously.
   */
  async runDispatchWave(bookingId: string, waveIndex: number): Promise<DispatchOfferSummary> {
    const booking = await this.store.getBooking(bookingId);
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.status !== 'SEARCHING') {
      return {
        bookingId,
        waveIndex,
        radiusKm: booking.searchRadiusKm,
        offeredVolunteerIds: [],
      };
    }

    const zone = await this.store.getZoneConfig(booking.countryCode, booking.zoneId);
    const radiusKm = zone.dispatchRadiiKm[waveIndex] ?? zone.dispatchRadiiKm.at(-1) ?? 8;
    const geohashes = getSearchGeohashCells(booking.pickup, radiusKm);

    const candidates = await this.store.queryOnlineVolunteersInGeohashes(
      booking.countryCode,
      geohashes
    );

    const eligible = candidates
      .filter((v) => {
        if (!v.currentLocation) return false;
        if (!v.skills.includes(booking.serviceType)) return false;
        if (v.cancellationCount30d > 5) return false;
        const dist = haversineDistanceKm(v.currentLocation, booking.pickup);
        return dist <= radiusKm;
      })
      .sort((a, b) => {
        const distA = haversineDistanceKm(a.currentLocation!, booking.pickup);
        const distB = haversineDistanceKm(b.currentLocation!, booking.pickup);
        return distA - distB;
      })
      .slice(0, 25); // Cap Routes API batch at 25 to control Google Maps cost

    const etaMap = await this.maps.computeShortlistEtas(
      booking.pickup,
      eligible.map((v) => ({ volunteerId: v.volunteerId, location: v.currentLocation! }))
    );

    const volunteerIds = eligible.map((v) => v.volunteerId);
    booking.searchWave = waveIndex + 1;
    booking.searchRadiusKm = radiusKm;
    booking.updatedAt = new Date().toISOString();
    await this.store.updateBooking(booking);

    if (volunteerIds.length > 0) {
      const connIds = await this.store.getWsConnectionsForUsers(volunteerIds);
      const stale = await this.notifications.sendToConnections(connIds, {
        type: 'booking.offer',
        payload: {
          bookingId: booking.bookingId,
          serviceType: booking.serviceType,
          reasonForVisit: booking.reasonForVisit,
          elderName: booking.elderName.split(' ')[0],
          pickupAddress: booking.pickup.addressLine,
          destinationAddress: booking.destination?.addressLine,
          scheduledFor: booking.scheduledFor,
          estimatedEarningMinor: booking.pricingEstimate.volunteerNetEarningMinor,
          currency: booking.pricingEstimate.currency,
          radiusKm,
          waveIndex,
          etas: Object.fromEntries(etaMap),
          expiresInSeconds: zone.waveTimeoutSeconds,
        },
      });
      await Promise.all(stale.map((id) => this.store.deleteWsConnection(id)));

      await Promise.all(
        eligible.map((v) =>
          this.notifications.sendPushToUser(
            v.volunteerId,
            'New Elder Help Request Nearby',
            `${booking.serviceType.replace('_', ' ')} • ${booking.pickup.addressLine}`,
            { bookingId: booking.bookingId }
          )
        )
      );
    }

    return {
      bookingId,
      waveIndex,
      radiusKm,
      offeredVolunteerIds: volunteerIds,
    };
  }

  /**
   * First volunteer to accept wins atomically; everyone else gets 409 ALREADY_TAKEN
   * and an immediate WebSocket dismissal.
   */
  async acceptBooking(
    bookingId: string,
    volunteerId: string
  ): Promise<{
    booking: Booking;
    healthSummary: VolunteerSharedHealthSummary | null;
    otherNotifiedCount: number;
  }> {
    const volunteer = await this.store.getVolunteer(volunteerId);
    if (!volunteer) {
      throw new AppError(404, 'VOLUNTEER_NOT_FOUND', 'Volunteer profile not found');
    }
    if (volunteer.verificationStatus !== 'VERIFIED') {
      throw new AppError(403, 'VOLUNTEER_NOT_VERIFIED', 'Only verified volunteers can accept jobs');
    }

    const nowIso = new Date().toISOString();
    const accepted = await this.store.atomicAcceptBooking({
      bookingId,
      volunteer,
      nowIso,
    });

    // Notify client & family via WebSocket + Push
    const clientConns = await this.store.getWsConnectionsForUsers([accepted.clientUserId]);
    await this.notifications.sendToConnections(clientConns, {
      type: 'booking.accepted',
      payload: {
        bookingId: accepted.bookingId,
        volunteerId: volunteer.volunteerId,
        volunteerName: volunteer.fullName,
        volunteerRating: volunteer.ratingAverage,
        verifiedBadge: volunteer.verifiedBadge,
        volunteerLocation: volunteer.currentLocation,
      },
    });
    await this.notifications.sendPushToUser(
      accepted.clientUserId,
      'Volunteer Assigned',
      `${volunteer.fullName} is on the way to assist ${accepted.elderName}.`,
      { bookingId: accepted.bookingId }
    );

    // Dismiss offer card for nearby volunteers immediately
    const geohashes = getSearchGeohashCells(accepted.pickup, accepted.searchRadiusKm);
    const nearby = await this.store.queryOnlineVolunteersInGeohashes(accepted.countryCode, geohashes);
    const losers = nearby.map((v) => v.volunteerId).filter((id) => id !== volunteerId);
    if (losers.length > 0) {
      const loserConns = await this.store.getWsConnectionsForUsers(losers);
      await this.notifications.sendToConnections(loserConns, {
        type: 'booking.taken',
        payload: { bookingId: accepted.bookingId, reason: 'already_taken' },
      });
    }

    const rawHealth = await this.store.getHealthProfile(accepted.elderId);
    const healthSummary = projectHealthForVolunteer({
      bookingStatus: accepted.status,
      serviceType: accepted.serviceType,
      elderName: accepted.elderName,
      profile: rawHealth,
    });

    if (healthSummary) {
      await this.store.appendAuditLog({
        auditId: generateId('aud'),
        timestamp: nowIso,
        actorId: volunteerId,
        actorRole: 'volunteer',
        action: 'VIEW_SHARED_HEALTH_SUMMARY',
        targetType: 'health_profile',
        targetId: accepted.elderId,
        metadata: { bookingId: accepted.bookingId },
      });
    }

    return {
      booking: sanitizeBookingForVolunteer(accepted),
      healthSummary,
      otherNotifiedCount: losers.length,
    };
  }

  async updateVolunteerTravelStatus(
    bookingId: string,
    volunteerId: string,
    nextStatus: 'ON_THE_WAY' | 'ARRIVED'
  ): Promise<Booking> {
    const booking = await this.store.getBooking(bookingId);
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.assignedVolunteerId !== volunteerId) {
      throw new AppError(403, 'FORBIDDEN', 'Only assigned volunteer can update status');
    }

    const nowIso = new Date().toISOString();
    booking.status = nextStatus;
    booking.updatedAt = nowIso;
    booking.version += 1;
    booking.timeline.push({
      status: nextStatus,
      timestamp: nowIso,
      actorId: volunteerId,
      actorRole: 'volunteer',
    });
    await this.store.updateBooking(booking);

    const clientConns = await this.store.getWsConnectionsForUsers([booking.clientUserId]);
    await this.notifications.sendToConnections(clientConns, {
      type: 'booking.status',
      payload: { bookingId, status: nextStatus, timestamp: nowIso },
    });

    return sanitizeBookingForVolunteer(booking);
  }

  async verifyArrivalOtp(bookingId: string, volunteerId: string, otp: string): Promise<Booking> {
    const booking = await this.store.getBooking(bookingId);
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.assignedVolunteerId !== volunteerId) {
      throw new AppError(403, 'FORBIDDEN', 'Only assigned volunteer can enter arrival OTP');
    }
    if (!verifyOtpHash(otp, booking.bookingId, booking.arrivalOtpHash, this.otpPepper)) {
      throw new AppError(400, 'INVALID_OTP', 'Arrival OTP does not match');
    }

    const nowIso = new Date().toISOString();
    booking.status = 'IN_PROGRESS';
    booking.otpVerifiedAt = nowIso;
    booking.startedAt = nowIso;
    booking.updatedAt = nowIso;
    booking.version += 1;
    booking.timeline.push({
      status: 'IN_PROGRESS',
      timestamp: nowIso,
      actorId: volunteerId,
      actorRole: 'volunteer',
      note: 'Arrival OTP verified; visit timer started',
    });
    await this.store.updateBooking(booking);

    const clientConns = await this.store.getWsConnectionsForUsers([booking.clientUserId]);
    await this.notifications.sendToConnections(clientConns, {
      type: 'booking.status',
      payload: { bookingId, status: 'IN_PROGRESS', timestamp: nowIso },
    });

    return sanitizeBookingForVolunteer(booking);
  }

  async completeVisit(
    bookingId: string,
    volunteerId: string,
    input: z.infer<typeof CompleteVisitSchema>
  ): Promise<Booking> {
    const booking = await this.store.getBooking(bookingId);
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.assignedVolunteerId !== volunteerId) {
      throw new AppError(403, 'FORBIDDEN', 'Only assigned volunteer can complete visit');
    }
    if (booking.status !== 'IN_PROGRESS') {
      throw new AppError(409, 'INVALID_STATE', 'Visit must be IN_PROGRESS (OTP verified) first');
    }

    const zone = await this.store.getZoneConfig(booking.countryCode, booking.zoneId);
    const nowIso = new Date().toISOString();
    const expenses = input.expenses.map((e) => ({
      expenseId: generateId('exp'),
      ...e,
      addedAt: nowIso,
    }));

    const distanceKm = booking.destination
      ? haversineDistanceKm(booking.pickup, booking.destination)
      : 0;

    const finalPricing = calculatePriceBreakdown({
      zone,
      serviceType: booking.serviceType,
      durationMinutes: input.actualDurationMinutes,
      distanceKm,
      waitingMinutes: input.waitingMinutes,
      expenses,
    });

    booking.expenses = expenses;
    booking.finalPricing = finalPricing;
    booking.status = 'COMPLETED';
    booking.completedAt = nowIso;
    booking.updatedAt = nowIso;
    booking.version += 1;
    booking.timeline.push({
      status: 'COMPLETED',
      timestamp: nowIso,
      actorId: volunteerId,
      actorRole: 'volunteer',
      note: input.completionNotes ?? 'Visit completed and final receipt generated',
    });

    await this.store.updateBooking(booking);

    const vol = await this.store.getVolunteer(volunteerId);
    if (vol) {
      vol.completedVisits += 1;
      vol.updatedAt = nowIso;
      await this.store.putVolunteer(vol);
    }

    const clientConns = await this.store.getWsConnectionsForUsers([booking.clientUserId]);
    await this.notifications.sendToConnections(clientConns, {
      type: 'booking.status',
      payload: {
        bookingId,
        status: 'COMPLETED',
        finalPricing,
        timestamp: nowIso,
      },
    });

    return sanitizeBookingForVolunteer(booking);
  }

  async cancelAndMaybeRedispatch(
    bookingId: string,
    actorId: string,
    actorRole: 'client' | 'family' | 'volunteer',
    reason?: string
  ): Promise<Booking> {
    const booking = await this.store.getBooking(bookingId);
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    const nowIso = new Date().toISOString();

    if (actorRole === 'volunteer') {
      if (booking.assignedVolunteerId !== actorId) {
        throw new AppError(403, 'FORBIDDEN', 'Not assigned to this booking');
      }
      const vol = await this.store.getVolunteer(actorId);
      if (vol) {
        vol.cancellationCount30d += 1;
        await this.store.putVolunteer(vol);
      }

      // Auto re-dispatch back to SEARCHING
      booking.assignedVolunteerId = undefined;
      booking.assignedVolunteerName = undefined;
      booking.assignedVolunteerPhotoUrl = undefined;
      booking.assignedVolunteerRating = undefined;
      booking.assignedVolunteerVerified = undefined;
      booking.status = 'SEARCHING';
      booking.searchWave = 0;
      booking.updatedAt = nowIso;
      booking.version += 1;
      booking.timeline.push({
        status: 'CANCELLED_BY_VOLUNTEER',
        timestamp: nowIso,
        actorId,
        actorRole: 'volunteer',
        note: reason ?? 'Volunteer cancelled; automatically re-dispatching',
      });
      await this.store.updateBooking(booking);
      await this.runDispatchWave(bookingId, 0);
      return booking;
    }

    if (booking.clientUserId !== actorId) {
      throw new AppError(403, 'FORBIDDEN', 'Only booking owner can cancel');
    }
    booking.status = 'CANCELLED_BY_CLIENT';
    booking.updatedAt = nowIso;
    booking.version += 1;
    booking.timeline.push({
      status: 'CANCELLED_BY_CLIENT',
      timestamp: nowIso,
      actorId,
      actorRole,
      note: reason ?? 'Cancelled by client/family',
    });
    await this.store.updateBooking(booking);
    return booking;
  }

  async escalateUnaccepted(bookingId: string): Promise<Booking> {
    const booking = await this.store.getBooking(bookingId);
    if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    if (booking.status !== 'SEARCHING') return booking;

    const nowIso = new Date().toISOString();
    booking.status = 'UNASSIGNED_ESCALATED';
    booking.updatedAt = nowIso;
    booking.version += 1;
    booking.timeline.push({
      status: 'UNASSIGNED_ESCALATED',
      timestamp: nowIso,
      actorId: 'system',
      actorRole: 'system',
      note: 'No volunteer accepted across all radius waves; escalated to support/admin',
    });
    await this.store.updateBooking(booking);

    await this.store.appendAuditLog({
      auditId: generateId('aud'),
      timestamp: nowIso,
      actorId: 'system',
      actorRole: 'system',
      action: 'BOOKING_UNASSIGNED_ESCALATED',
      targetType: 'booking',
      targetId: bookingId,
      metadata: { zoneId: booking.zoneId, wave: booking.searchWave },
    });

    const clientConns = await this.store.getWsConnectionsForUsers([booking.clientUserId]);
    await this.notifications.sendToConnections(clientConns, {
      type: 'booking.escalated',
      payload: {
        bookingId,
        message: 'No volunteer accepted yet. You can retry dispatch or reschedule.',
      },
    });
    return booking;
  }
}

export function sanitizeBookingForVolunteer(booking: Booking): Booking {
  const clone = structuredClone(booking);
  delete clone.arrivalOtpPlain;
  return clone;
}
