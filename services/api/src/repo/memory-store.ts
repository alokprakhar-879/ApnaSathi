import {
  DEFAULT_BIHAR_ZONE_CONFIG,
  GLOBAL_DEFAULT_ZONES,
  type AuditLogEntry,
  type Booking,
  type BookingStatus,
  type GeoPoint,
  type HealthNeedsProfile,
  type RatingRecord,
  type ReportDispute,
  type UserProfile,
  type VolunteerProfile,
  type VolunteerVerificationStatus,
  type ZonePricingConfig,
} from '@apno-saath/core';
import { AppError } from '../lib/crypto.js';
import type {
  ApnoSaathStore,
  ChatMessageRecord,
  PaymentRecord,
  WsConnectionRecord,
} from './store.js';

export class InMemoryStore implements ApnoSaathStore {
  private readonly idempotency = new Map<string, string>();
  private readonly govIds = new Map<string, string>();
  private readonly users = new Map<string, UserProfile>();
  private readonly healthProfiles = new Map<string, HealthNeedsProfile>();
  private readonly volunteers = new Map<string, VolunteerProfile>();
  private readonly bookings = new Map<string, Booking>();
  private readonly chats = new Map<string, ChatMessageRecord[]>();
  private readonly ratings = new Map<string, RatingRecord>();
  private readonly reports = new Map<string, ReportDispute>();
  private readonly payments = new Map<string, PaymentRecord>();
  private readonly zones = new Map<string, ZonePricingConfig>();
  private readonly audits: AuditLogEntry[] = [];
  private readonly wsConnections = new Map<string, WsConnectionRecord>();

  constructor() {
    for (const [zoneId, cfg] of Object.entries(GLOBAL_DEFAULT_ZONES)) {
      this.zones.set(`${cfg.countryCode}#${zoneId}`, structuredClone(cfg));
    }
  }

  async acquireIdempotencyKey(userId: string, key: string, bookingId: string): Promise<string | null> {
    const composite = `${userId}#${key}`;
    const existing = this.idempotency.get(composite);
    if (existing) return existing;
    this.idempotency.set(composite, bookingId);
    return null;
  }

  async claimGovIdHash(govIdHash: string, volunteerId: string): Promise<boolean> {
    const existing = this.govIds.get(govIdHash);
    if (existing && existing !== volunteerId) return false;
    this.govIds.set(govIdHash, volunteerId);
    return true;
  }

  async getUser(userId: string): Promise<UserProfile | null> {
    return this.users.get(userId) ?? null;
  }

  async putUser(user: UserProfile): Promise<void> {
    this.users.set(user.userId, structuredClone(user));
  }

  async getHealthProfile(elderId: string): Promise<HealthNeedsProfile | null> {
    return this.healthProfiles.get(elderId) ?? null;
  }

  async putHealthProfile(profile: HealthNeedsProfile): Promise<void> {
    this.healthProfiles.set(profile.elderId, structuredClone(profile));
  }

  async deleteHealthProfile(elderId: string): Promise<void> {
    this.healthProfiles.delete(elderId);
  }

  async getVolunteer(volunteerId: string): Promise<VolunteerProfile | null> {
    return this.volunteers.get(volunteerId) ?? null;
  }

  async putVolunteer(volunteer: VolunteerProfile): Promise<void> {
    this.volunteers.set(volunteer.volunteerId, structuredClone(volunteer));
  }

  async updateVolunteerLocationAndOnline(
    volunteerId: string,
    isOnline: boolean,
    location?: GeoPoint,
    geohash5?: string
  ): Promise<VolunteerProfile> {
    const existing = this.volunteers.get(volunteerId);
    if (!existing) {
      throw new AppError(404, 'VOLUNTEER_NOT_FOUND', 'Volunteer profile not found');
    }
    const updated: VolunteerProfile = {
      ...existing,
      isOnline,
      currentLocation: location ?? existing.currentLocation,
      geohash5: geohash5 ?? existing.geohash5,
      updatedAt: new Date().toISOString(),
    };
    this.volunteers.set(volunteerId, updated);
    return structuredClone(updated);
  }

  async updateVolunteerVerification(
    volunteerId: string,
    status: VolunteerVerificationStatus
  ): Promise<VolunteerProfile> {
    const existing = this.volunteers.get(volunteerId);
    if (!existing) {
      throw new AppError(404, 'VOLUNTEER_NOT_FOUND', 'Volunteer profile not found');
    }
    const updated: VolunteerProfile = {
      ...existing,
      verificationStatus: status,
      verifiedBadge: status === 'VERIFIED',
      updatedAt: new Date().toISOString(),
    };
    this.volunteers.set(volunteerId, updated);
    return structuredClone(updated);
  }

  async queryOnlineVolunteersInGeohashes(
    countryCode: string,
    geohashes: string[]
  ): Promise<VolunteerProfile[]> {
    const set = new Set(geohashes);
    const out: VolunteerProfile[] = [];
    for (const v of this.volunteers.values()) {
      if (
        v.countryCode === countryCode.toUpperCase() &&
        v.isOnline &&
        v.verificationStatus === 'VERIFIED' &&
        v.geohash5 &&
        set.has(v.geohash5)
      ) {
        out.push(structuredClone(v));
      }
    }
    return out;
  }

  async listVolunteersByStatus(status: VolunteerVerificationStatus): Promise<VolunteerProfile[]> {
    return Array.from(this.volunteers.values())
      .filter((v) => v.verificationStatus === status)
      .map((v) => structuredClone(v));
  }

  async putBooking(booking: Booking): Promise<void> {
    this.bookings.set(booking.bookingId, structuredClone(booking));
  }

  async getBooking(bookingId: string): Promise<Booking | null> {
    const b = this.bookings.get(bookingId);
    return b ? structuredClone(b) : null;
  }

  async atomicAcceptBooking(params: {
    bookingId: string;
    volunteer: VolunteerProfile;
    nowIso: string;
  }): Promise<Booking> {
    const booking = this.bookings.get(params.bookingId);
    if (!booking) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }
    // Mirrors DynamoDB ConditionExpression: #status = :searching AND attribute_not_exists(assignedVolunteerId)
    if (booking.status !== 'SEARCHING' || booking.assignedVolunteerId) {
      throw new AppError(409, 'ALREADY_TAKEN', 'This request was already accepted by another volunteer');
    }

    const updated: Booking = {
      ...booking,
      status: 'ACCEPTED',
      assignedVolunteerId: params.volunteer.volunteerId,
      assignedVolunteerName: params.volunteer.fullName,
      assignedVolunteerPhotoUrl: params.volunteer.photoUrl,
      assignedVolunteerRating: params.volunteer.ratingAverage,
      assignedVolunteerVerified: params.volunteer.verifiedBadge,
      version: booking.version + 1,
      updatedAt: params.nowIso,
      timeline: [
        ...booking.timeline,
        {
          status: 'ACCEPTED',
          timestamp: params.nowIso,
          actorId: params.volunteer.volunteerId,
          actorRole: 'volunteer',
          note: `${params.volunteer.fullName} accepted the request`,
        },
      ],
    };
    this.bookings.set(booking.bookingId, updated);
    return structuredClone(updated);
  }

  async updateBooking(booking: Booking): Promise<void> {
    this.bookings.set(booking.bookingId, structuredClone(booking));
  }

  async listBookingsForClient(clientUserId: string): Promise<Booking[]> {
    return Array.from(this.bookings.values())
      .filter((b) => b.clientUserId === clientUserId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => structuredClone(b));
  }

  async listBookingsForVolunteer(volunteerId: string): Promise<Booking[]> {
    return Array.from(this.bookings.values())
      .filter((b) => b.assignedVolunteerId === volunteerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => structuredClone(b));
  }

  async listBookingsByStatus(countryCode: string, status: BookingStatus): Promise<Booking[]> {
    return Array.from(this.bookings.values())
      .filter((b) => b.countryCode === countryCode.toUpperCase() && b.status === status)
      .map((b) => structuredClone(b));
  }

  async listDueScheduledBookings(nowIso: string): Promise<Booking[]> {
    return Array.from(this.bookings.values())
      .filter((b) => b.isScheduled && b.status === 'SEARCHING' && b.scheduledFor <= nowIso)
      .map((b) => structuredClone(b));
  }

  async appendChatMessage(msg: ChatMessageRecord): Promise<void> {
    const arr = this.chats.get(msg.bookingId) ?? [];
    arr.push(structuredClone(msg));
    this.chats.set(msg.bookingId, arr);
  }

  async listChatMessages(bookingId: string): Promise<ChatMessageRecord[]> {
    return (this.chats.get(bookingId) ?? []).map((m) => structuredClone(m));
  }

  async putRating(rating: RatingRecord): Promise<void> {
    this.ratings.set(rating.bookingId, structuredClone(rating));
    const vol = this.volunteers.get(rating.volunteerId);
    if (vol) {
      const total = vol.ratingAverage * vol.ratingCount + rating.score;
      vol.ratingCount += 1;
      vol.ratingAverage = Number((total / vol.ratingCount).toFixed(2));
      this.volunteers.set(vol.volunteerId, vol);
    }
  }

  async putReport(report: ReportDispute): Promise<void> {
    this.reports.set(report.reportId, structuredClone(report));
  }

  async listReports(): Promise<ReportDispute[]> {
    return Array.from(this.reports.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  async updateReportStatus(
    reportId: string,
    status: ReportDispute['status'],
    adminNotes?: string
  ): Promise<ReportDispute> {
    const existing = this.reports.get(reportId);
    if (!existing) throw new AppError(404, 'REPORT_NOT_FOUND', 'Report not found');
    const updated: ReportDispute = {
      ...existing,
      status,
      adminNotes: adminNotes ?? existing.adminNotes,
      updatedAt: new Date().toISOString(),
    };
    this.reports.set(reportId, updated);
    return structuredClone(updated);
  }

  async putPayment(payment: PaymentRecord): Promise<void> {
    this.payments.set(payment.paymentId, structuredClone(payment));
  }

  async listPaymentsForVolunteer(volunteerId: string): Promise<PaymentRecord[]> {
    return Array.from(this.payments.values()).filter((p) => p.volunteerId === volunteerId);
  }

  async getZoneConfig(countryCode: string, zoneId: string): Promise<ZonePricingConfig> {
    const key = `${countryCode.toUpperCase()}#${zoneId}`;
    return structuredClone(this.zones.get(key) ?? DEFAULT_BIHAR_ZONE_CONFIG);
  }

  async putZoneConfig(config: ZonePricingConfig): Promise<void> {
    this.zones.set(`${config.countryCode.toUpperCase()}#${config.zoneId}`, structuredClone(config));
  }

  async appendAuditLog(entry: AuditLogEntry): Promise<void> {
    this.audits.push(structuredClone(entry));
  }

  async listAuditLogs(yearMonth: string): Promise<AuditLogEntry[]> {
    return this.audits
      .filter((a) => a.timestamp.startsWith(yearMonth))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  async putWsConnection(conn: WsConnectionRecord): Promise<void> {
    this.wsConnections.set(conn.connectionId, structuredClone(conn));
  }

  async deleteWsConnection(connectionId: string): Promise<void> {
    this.wsConnections.delete(connectionId);
  }

  async getWsConnectionsForUsers(userIds: string[]): Promise<string[]> {
    const set = new Set(userIds);
    return Array.from(this.wsConnections.values())
      .filter((c) => set.has(c.userId))
      .map((c) => c.connectionId);
  }

  async exportUserData(userId: string): Promise<Record<string, unknown>> {
    return {
      exportedAt: new Date().toISOString(),
      user: this.users.get(userId) ?? null,
      healthProfiles: Array.from(this.healthProfiles.values()).filter(
        (h) => h.ownerUserId === userId
      ),
      bookings: await this.listBookingsForClient(userId),
      volunteerProfile: this.volunteers.get(userId) ?? null,
    };
  }

  async deleteUserData(userId: string): Promise<void> {
    this.users.delete(userId);
    for (const [elderId, hp] of this.healthProfiles.entries()) {
      if (hp.ownerUserId === userId) {
        this.healthProfiles.delete(elderId);
      }
    }
    for (const [id, b] of this.bookings.entries()) {
      if (b.clientUserId === userId) {
        this.bookings.set(id, {
          ...b,
          elderName: '[REDACTED]',
          notes: undefined,
          pickup: { ...b.pickup, addressLine: '[REDACTED]', landmark: undefined },
          destination: b.destination
            ? { ...b.destination, addressLine: '[REDACTED]', landmark: undefined }
            : undefined,
        });
      }
    }
  }
}
