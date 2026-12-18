import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import {
  calculatePriceBreakdown,
  CompleteVisitSchema,
  CreateBookingSchema,
  encodeGeohash,
  getEmergencyNumbersForCountry,
  HealthNeedsSchema,
  projectHealthForVolunteer,
  RatingSchema,
  ReportProblemSchema,
  VerifyOtpSchema,
  VolunteerOnboardingSchema,
  type ZonePricingConfig,
} from '@apno-saath/core';
import { z } from 'zod';
import { extractAuthContext, requireOwnerOrAdmin, requireRole } from '../lib/auth.js';
import { AppError, generateId, hashGovId } from '../lib/crypto.js';
import { selectPaymentGateway } from '../lib/payments.js';
import { sanitizeBookingForVolunteer } from '../services/dispatch-service.js';
import { getContainer, type AppContainer } from './runtime.js';

const s3 = new S3Client({ region: process.env.AWS_REGION ?? 'ap-south-1' });

const ALLOWED_CORS_ORIGIN = process.env.CORS_ALLOW_ORIGIN ?? '*';

function json(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': ALLOWED_CORS_ORIGIN,
      'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Test-User-Id,X-Test-Roles',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'X-Content-Type-Options': 'nosniff',
    },
    body: JSON.stringify(body),
  };
}

function parseBody<T>(
  event: APIGatewayProxyEvent,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): T {
  let raw: unknown = {};
  if (event.body) {
    try {
      raw = JSON.parse(event.body);
    } catch {
      throw new AppError(400, 'INVALID_JSON', 'Request body must be valid JSON');
    }
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request payload', {
      issues: parsed.error.issues,
    });
  }
  return parsed.data;
}

export function buildRestHandler(containerOverride?: AppContainer) {
  return async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
    if (event.httpMethod === 'OPTIONS') {
      return json(204, {});
    }

    const container = containerOverride ?? getContainer();
    const { store, maps, notifications, dispatch } = container;
    const method = event.httpMethod.toUpperCase();
    const path = event.path.replace(/\/+$/, '') || '/';

    try {
      // Public health & emergency directory endpoints
      if (method === 'GET' && path === '/v1/health') {
        return json(200, { status: 'ok', service: 'apno-saath-api', timestamp: new Date().toISOString() });
      }

      if (method === 'GET' && path === '/v1/config/emergency') {
        const cc = event.queryStringParameters?.country ?? 'IN';
        return json(200, getEmergencyNumbersForCountry(cc));
      }

      if (method === 'GET' && path === '/v1/config/zone') {
        const cc = event.queryStringParameters?.country ?? 'IN';
        const zoneId = event.queryStringParameters?.zoneId ?? 'IN-BIHAR-BEGUSARAI';
        return json(200, await store.getZoneConfig(cc, zoneId));
      }

      // Payment Provider Webhooks (authenticated by HMAC signature, not Cognito JWT)
      if (method === 'POST' && path === '/v1/webhooks/razorpay') {
        const sig = event.headers['x-razorpay-signature'] ?? '';
        const gw = selectPaymentGateway('IN', 'UPI');
        if (!(await gw.verifyWebhookSignature(event.body ?? '', sig))) {
          throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay signature');
        }
        return json(200, { received: true });
      }

      if (method === 'POST' && path === '/v1/webhooks/stripe') {
        const sig = event.headers['stripe-signature'] ?? '';
        const gw = selectPaymentGateway('US', 'CARD');
        if (!(await gw.verifyWebhookSignature(event.body ?? '', sig))) {
          throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Stripe signature');
        }
        return json(200, { received: true });
      }

      // Authenticated endpoints below
      const auth = extractAuthContext(event);

      // Maps proxy (hides server key from clients & enforces rate/usage)
      if (method === 'POST' && path === '/v1/maps/autocomplete') {
        const body = parseBody(
          event,
          z.object({
            query: z.string().min(2).max(120),
            countryCode: z.string().length(2).default('IN'),
            sessionToken: z.string().optional(),
          })
        );
        const suggestions = await maps.autocompletePlaces(body.query, body.countryCode, body.sessionToken);
        return json(200, { suggestions });
      }

      if (method === 'POST' && path === '/v1/maps/geocode') {
        const body = parseBody(
          event,
          z.object({ address: z.string().min(3).max(250), countryCode: z.string().length(2).default('IN') })
        );
        const location = await maps.geocodeAddress(body.address, body.countryCode);
        return json(200, { location });
      }

      // Upfront estimate
      if (method === 'POST' && path === '/v1/bookings/estimate') {
        const body = parseBody(
          event,
          z.object({
            countryCode: z.string().length(2).default('IN'),
            zoneId: z.string().default('IN-BIHAR-BEGUSARAI'),
            serviceType: z.enum([
              'hospital_accompany',
              'medicine_pickup',
              'errand_groceries',
              'companionship',
              'full_day',
            ]),
            durationMinutes: z.number().int().min(30).max(720).default(120),
            distanceKm: z.number().min(0).max(100).optional(),
          })
        );
        const zone = await store.getZoneConfig(body.countryCode, body.zoneId);
        const breakdown = calculatePriceBreakdown({
          zone,
          serviceType: body.serviceType,
          durationMinutes: body.durationMinutes,
          distanceKm: body.distanceKm,
        });
        return json(200, { zoneName: zone.zoneName, breakdown });
      }

      // Bookings CRUD & Dispatch lifecycle
      if (method === 'POST' && path === '/v1/bookings') {
        requireRole(auth, ['client', 'family', 'admin']);
        const input = parseBody(event, CreateBookingSchema);
        const result = await dispatch.createBooking(auth.userId, input);
        return json(201, result);
      }

      if (method === 'GET' && path === '/v1/bookings') {
        if (auth.roles.includes('volunteer') && event.queryStringParameters?.scope === 'volunteer') {
          const items = await store.listBookingsForVolunteer(auth.userId);
          return json(200, { bookings: items.map(sanitizeBookingForVolunteer) });
        }
        const items = await store.listBookingsForClient(auth.userId);
        return json(200, { bookings: items });
      }

      const bookingMatch = path.match(/^\/v1\/bookings\/([^/]+)$/);
      if (method === 'GET' && bookingMatch) {
        const booking = await store.getBooking(bookingMatch[1]!);
        if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (
          booking.clientUserId !== auth.userId &&
          booking.assignedVolunteerId !== auth.userId &&
          !auth.roles.includes('admin')
        ) {
          throw new AppError(403, 'FORBIDDEN', 'No access to this booking');
        }
        const isVolunteerView = booking.assignedVolunteerId === auth.userId && !auth.roles.includes('admin');
        let healthSummary = null;
        if (isVolunteerView) {
          const hp = await store.getHealthProfile(booking.elderId);
          healthSummary = projectHealthForVolunteer({
            bookingStatus: booking.status,
            serviceType: booking.serviceType,
            elderName: booking.elderName,
            profile: hp,
          });
        }
        return json(200, {
          booking: isVolunteerView ? sanitizeBookingForVolunteer(booking) : booking,
          healthSummary,
        });
      }

      const acceptMatch = path.match(/^\/v1\/bookings\/([^/]+)\/accept$/);
      if (method === 'POST' && acceptMatch) {
        requireRole(auth, ['volunteer', 'admin']);
        const res = await dispatch.acceptBooking(acceptMatch[1]!, auth.userId);
        return json(200, res);
      }

      const statusMatch = path.match(/^\/v1\/bookings\/([^/]+)\/status$/);
      if (method === 'POST' && statusMatch) {
        requireRole(auth, ['volunteer']);
        const body = parseBody(event, z.object({ status: z.enum(['ON_THE_WAY', 'ARRIVED']) }));
        const updated = await dispatch.updateVolunteerTravelStatus(
          statusMatch[1]!,
          auth.userId,
          body.status
        );
        return json(200, { booking: updated });
      }

      const otpMatch = path.match(/^\/v1\/bookings\/([^/]+)\/verify-otp$/);
      if (method === 'POST' && otpMatch) {
        requireRole(auth, ['volunteer']);
        const body = parseBody(event, VerifyOtpSchema);
        const updated = await dispatch.verifyArrivalOtp(otpMatch[1]!, auth.userId, body.otp);
        return json(200, { booking: updated });
      }

      const completeMatch = path.match(/^\/v1\/bookings\/([^/]+)\/complete$/);
      if (method === 'POST' && completeMatch) {
        requireRole(auth, ['volunteer']);
        const body = parseBody(event, CompleteVisitSchema);
        const updated = await dispatch.completeVisit(completeMatch[1]!, auth.userId, body);
        return json(200, { booking: updated });
      }

      const cancelMatch = path.match(/^\/v1\/bookings\/([^/]+)\/cancel$/);
      if (method === 'POST' && cancelMatch) {
        const body = parseBody(event, z.object({ reason: z.string().max(300).optional() }));
        const role = auth.roles.includes('volunteer')
          ? 'volunteer'
          : auth.roles.includes('family')
            ? 'family'
            : 'client';
        const updated = await dispatch.cancelAndMaybeRedispatch(
          cancelMatch[1]!,
          auth.userId,
          role,
          body.reason
        );
        return json(200, { booking: updated });
      }

      const callMatch = path.match(/^\/v1\/bookings\/([^/]+)\/masked-call$/);
      if (method === 'POST' && callMatch) {
        const booking = await store.getBooking(callMatch[1]!);
        if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        if (booking.clientUserId !== auth.userId && booking.assignedVolunteerId !== auth.userId) {
          throw new AppError(403, 'FORBIDDEN', 'Only booking participants can initiate masked call');
        }
        const session = await notifications.createMaskedCallSession(
          booking.bookingId,
          'masked-caller',
          'masked-callee'
        );
        return json(200, { session });
      }

      const rateMatch = path.match(/^\/v1\/bookings\/([^/]+)\/rate$/);
      if (method === 'POST' && rateMatch) {
        const booking = await store.getBooking(rateMatch[1]!);
        if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        requireOwnerOrAdmin(auth, booking.clientUserId);
        if (!booking.assignedVolunteerId) {
          throw new AppError(400, 'NO_VOLUNTEER', 'Cannot rate booking without an assigned volunteer');
        }
        const body = parseBody(event, RatingSchema);
        const rating = {
          bookingId: booking.bookingId,
          clientUserId: auth.userId,
          volunteerId: booking.assignedVolunteerId,
          score: body.score,
          comment: body.comment,
          markFavourite: body.markFavourite,
          createdAt: new Date().toISOString(),
        };
        await store.putRating(rating);
        if (body.markFavourite) {
          const user = await store.getUser(auth.userId);
          if (user && !user.favouriteVolunteerIds.includes(booking.assignedVolunteerId)) {
            user.favouriteVolunteerIds.push(booking.assignedVolunteerId);
            await store.putUser(user);
          }
        }
        return json(201, { rating });
      }

      const reportMatch = path.match(/^\/v1\/bookings\/([^/]+)\/report$/);
      if (method === 'POST' && reportMatch) {
        const body = parseBody(event, ReportProblemSchema);
        const report = {
          reportId: generateId('rep'),
          bookingId: reportMatch[1]!,
          reporterUserId: auth.userId,
          reporterRole: auth.roles[0] ?? ('client' as const),
          category: body.category,
          description: body.description,
          status: 'OPEN' as const,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await store.putReport(report);
        return json(201, { report });
      }

      // Payments
      if (method === 'POST' && path === '/v1/payments/intent') {
        const body = parseBody(
          event,
          z.object({ bookingId: z.string(), method: z.enum(['UPI', 'CARD', 'CASH']) })
        );
        const booking = await store.getBooking(body.bookingId);
        if (!booking) throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
        requireOwnerOrAdmin(auth, booking.clientUserId);

        const breakdown = booking.finalPricing ?? booking.pricingEstimate;
        const gw = selectPaymentGateway(booking.countryCode, body.method);
        const order = await gw.createOrder({
          bookingId: booking.bookingId,
          amountMinor: breakdown.totalClientPayableMinor,
          currency: breakdown.currency,
          clientUserId: booking.clientUserId,
        });

        await store.putPayment({
          paymentId: order.paymentId,
          bookingId: booking.bookingId,
          clientUserId: booking.clientUserId,
          volunteerId: booking.assignedVolunteerId,
          provider: order.provider,
          providerOrderId: order.providerOrderId,
          amountMinor: order.amountMinor,
          currency: order.currency,
          status: order.status,
          createdAt: new Date().toISOString(),
        });

        if (body.method === 'CASH') {
          booking.paymentMethod = 'CASH';
          booking.paymentStatus = 'CASH_RECORDED';
          await store.updateBooking(booking);
        }

        return json(201, { order });
      }

      // Volunteer onboarding, availability, location, uploads, earnings
      if (method === 'POST' && path === '/v1/volunteers/onboard') {
        const input = parseBody(event, VolunteerOnboardingSchema);
        const govHash = hashGovId(input.govIdType, input.govIdLast4, input.localReferralPhone);
        const claimed = await store.claimGovIdHash(govHash, auth.userId);
        if (!claimed) {
          throw new AppError(
            409,
            'DUPLICATE_ACCOUNT',
            'An account with this government ID & referral already exists'
          );
        }

        const nowIso = new Date().toISOString();
        const volunteer = {
          volunteerId: auth.userId,
          userId: auth.userId,
          fullName: input.fullName,
          phoneE164: input.phoneE164,
          countryCode: input.countryCode,
          zoneId: input.zoneId,
          ageConfirmed18Plus: input.ageConfirmed18Plus,
          verificationStatus: 'PENDING' as const,
          verifiedBadge: false,
          govIdType: input.govIdType,
          govIdLast4: input.govIdLast4,
          govIdS3Key: input.govIdS3Key,
          selfieS3Key: input.selfieS3Key,
          localReferralName: input.localReferralName,
          localReferralPhone: input.localReferralPhone,
          backgroundCheckStatus: 'not_applicable' as const,
          skills: input.skills,
          languages: input.languages,
          vehicle: input.vehicle,
          availabilityHours: input.availabilityHours,
          isOnline: false,
          ratingAverage: 5.0,
          ratingCount: 0,
          completedVisits: 0,
          responseRatePercent: 100,
          cancellationCount30d: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await store.putVolunteer(volunteer);
        return json(201, { volunteer });
      }

      if (method === 'PUT' && path === '/v1/volunteers/availability') {
        requireRole(auth, ['volunteer', 'admin']);
        const body = parseBody(
          event,
          z.object({
            isOnline: z.boolean(),
            lat: z.number().min(-90).max(90).optional(),
            lng: z.number().min(-180).max(180).optional(),
          })
        );
        const location =
          body.lat !== undefined && body.lng !== undefined
            ? { lat: body.lat, lng: body.lng }
            : undefined;
        const geohash5 = location ? encodeGeohash(location.lat, location.lng, 5) : undefined;
        const updated = await store.updateVolunteerLocationAndOnline(
          auth.userId,
          body.isOnline,
          location,
          geohash5
        );
        return json(200, { volunteer: updated });
      }

      if (method === 'GET' && path === '/v1/volunteers/presign-upload') {
        const docType = event.queryStringParameters?.docType ?? 'receipt';
        const bucket = process.env.DOCUMENTS_BUCKET_NAME;
        const key = `uploads/${auth.userId}/${docType}-${Date.now()}.jpg`;
        if (!bucket) {
          return json(200, { key, uploadUrl: `https://sandbox-s3.local/${key}` });
        }
        const uploadUrl = await getSignedUrl(
          s3,
          new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: 'image/jpeg' }),
          { expiresIn: 300 }
        );
        return json(200, { key, uploadUrl });
      }

      if (method === 'GET' && path === '/v1/volunteers/earnings') {
        requireRole(auth, ['volunteer', 'admin']);
        const payments = await store.listPaymentsForVolunteer(auth.userId);
        const totalMinor = payments.reduce((sum, p) => sum + p.amountMinor, 0);
        return json(200, { totalMinor, payments });
      }

      // Health & Needs Profile (Consent-gated, DPDP Act 2023 & GDPR)
      const healthMatch = path.match(/^\/v1\/elders\/([^/]+)\/health-profile$/);
      if (healthMatch) {
        const elderId = healthMatch[1]!;
        if (method === 'GET') {
          const hp = await store.getHealthProfile(elderId);
          if (hp) requireOwnerOrAdmin(auth, hp.ownerUserId);
          return json(200, { healthProfile: hp });
        }
        if (method === 'PUT') {
          const input = parseBody(event, HealthNeedsSchema);
          const nowIso = new Date().toISOString();
          const profile = {
            elderId,
            ownerUserId: auth.userId,
            consentGranted: input.consentGranted,
            consentGrantedAt: input.consentGranted ? nowIso : undefined,
            consentVersion: input.consentVersion,
            age: input.age,
            mobilityNeed: input.mobilityNeed,
            preferredLanguages: input.preferredLanguages,
            allergies: input.allergies,
            regularMedicines: input.regularMedicines,
            preferredDoctorOrHospital: input.preferredDoctorOrHospital,
            emergencyContacts: input.emergencyContacts,
            notesForVolunteer: input.notesForVolunteer,
            updatedAt: nowIso,
          };
          await store.putHealthProfile(profile);
          return json(200, { healthProfile: profile });
        }
        if (method === 'DELETE') {
          const existing = await store.getHealthProfile(elderId);
          if (existing) requireOwnerOrAdmin(auth, existing.ownerUserId);
          await store.deleteHealthProfile(elderId);
          return json(200, { deleted: true });
        }
      }

      // Privacy Export & Delete (DPDP Act 2023 / GDPR)
      if (method === 'GET' && path === '/v1/privacy/export') {
        const data = await store.exportUserData(auth.userId);
        await store.appendAuditLog({
          auditId: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: auth.userId,
          actorRole: auth.roles[0] ?? 'client',
          action: 'PRIVACY_DATA_EXPORT',
          targetType: 'user',
          targetId: auth.userId,
        });
        return json(200, data);
      }

      if (method === 'POST' && path === '/v1/privacy/delete') {
        await store.deleteUserData(auth.userId);
        await store.appendAuditLog({
          auditId: generateId('aud'),
          timestamp: new Date().toISOString(),
          actorId: auth.userId,
          actorRole: auth.roles[0] ?? 'client',
          action: 'PRIVACY_DATA_DELETE',
          targetType: 'user',
          targetId: auth.userId,
        });
        return json(200, { deleted: true });
      }

      // Admin Panel Endpoints
      if (path.startsWith('/v1/admin/')) {
        requireRole(auth, ['admin']);

        if (method === 'GET' && path === '/v1/admin/volunteers/pending') {
          const pending = await store.listVolunteersByStatus('PENDING');
          return json(200, { volunteers: pending });
        }

        const verifyMatch = path.match(/^\/v1\/admin\/volunteers\/([^/]+)\/verify$/);
        if (method === 'POST' && verifyMatch) {
          const body = parseBody(
            event,
            z.object({ status: z.enum(['VERIFIED', 'REJECTED', 'SUSPENDED']) })
          );
          const updated = await store.updateVolunteerVerification(verifyMatch[1]!, body.status);
          await store.appendAuditLog({
            auditId: generateId('aud'),
            timestamp: new Date().toISOString(),
            actorId: auth.userId,
            actorRole: 'admin',
            action: `VOLUNTEER_${body.status}`,
            targetType: 'volunteer',
            targetId: verifyMatch[1]!,
          });
          return json(200, { volunteer: updated });
        }

        if (method === 'GET' && path === '/v1/admin/bookings/live') {
          const cc = event.queryStringParameters?.country ?? 'IN';
          const [searching, accepted, inProgress, escalated] = await Promise.all([
            store.listBookingsByStatus(cc, 'SEARCHING'),
            store.listBookingsByStatus(cc, 'ACCEPTED'),
            store.listBookingsByStatus(cc, 'IN_PROGRESS'),
            store.listBookingsByStatus(cc, 'UNASSIGNED_ESCALATED'),
          ]);
          return json(200, { searching, accepted, inProgress, escalated });
        }

        if (method === 'GET' && path === '/v1/admin/reports') {
          return json(200, { reports: await store.listReports() });
        }

        const resolveMatch = path.match(/^\/v1\/admin\/reports\/([^/]+)\/resolve$/);
        if (method === 'POST' && resolveMatch) {
          const body = parseBody(
            event,
            z.object({
              status: z.enum(['UNDER_REVIEW', 'RESOLVED', 'ESCALATED']),
              adminNotes: z.string().max(500).optional(),
            })
          );
          const updated = await store.updateReportStatus(
            resolveMatch[1]!,
            body.status,
            body.adminNotes
          );
          return json(200, { report: updated });
        }

        if (method === 'PUT' && path === '/v1/admin/config/zone') {
          const body = parseBody(event, z.custom<ZonePricingConfig>());
          await store.putZoneConfig({ ...body, updatedAt: new Date().toISOString() });
          await store.appendAuditLog({
            auditId: generateId('aud'),
            timestamp: new Date().toISOString(),
            actorId: auth.userId,
            actorRole: 'admin',
            action: 'UPDATE_ZONE_PRICING',
            targetType: 'config',
            targetId: body.zoneId,
          });
          return json(200, { saved: true });
        }

        if (method === 'GET' && path === '/v1/admin/audit-logs') {
          const ym = event.queryStringParameters?.month ?? new Date().toISOString().slice(0, 7);
          return json(200, { logs: await store.listAuditLogs(ym) });
        }
      }

      return json(404, { error: 'NOT_FOUND', message: `No route for ${method} ${path}` });
    } catch (err) {
      if (err instanceof AppError) {
        return json(err.statusCode, { error: err.code, message: err.message, details: err.details });
      }
      console.error('Unhandled API error', err);
      return json(500, { error: 'INTERNAL_ERROR', message: 'An unexpected error occurred' });
    }
  };
}

export const handler = buildRestHandler();
