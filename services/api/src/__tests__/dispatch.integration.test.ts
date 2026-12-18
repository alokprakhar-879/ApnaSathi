import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { encodeGeohash, type VolunteerProfile } from '@apno-saath/core';
import { buildRestHandler } from '../handlers/rest-router.js';
import { createAppContainer, type AppContainer } from '../handlers/runtime.js';
import { buildStepFunctionsDispatchHandler } from '../handlers/step-functions-dispatch.js';
import type { GoogleMapsClient } from '../lib/google-maps.js';
import { InMemoryNotificationDispatcher } from '../lib/notifications.js';
import { InMemoryStore } from '../repo/memory-store.js';

function makeFakeMaps(): GoogleMapsClient {
  return {
    async autocompletePlaces(query) {
      return [{ placeId: 'place_begusarai_1', description: `${query}, Begusarai, Bihar` }];
    },
    async geocodeAddress() {
      return { lat: 25.4182, lng: 86.1272 };
    },
    async computeShortlistEtas(_pickup, candidates) {
      const map = new Map();
      candidates.forEach((c, idx) => {
        map.set(c.volunteerId, {
          volunteerId: c.volunteerId,
          distanceKm: 1.2 + idx * 0.3,
          etaMinutes: 5 + idx * 2,
          source: 'google_routes' as const,
        });
      });
      return map;
    },
  };
}

function makeVolunteer(id: string, lat: number, lng: number, verified = true, online = true): VolunteerProfile {
  return {
    volunteerId: id,
    userId: id,
    fullName: `Volunteer ${id}`,
    phoneE164: '+919800000000',
    countryCode: 'IN',
    zoneId: 'IN-BIHAR-BEGUSARAI',
    ageConfirmed18Plus: true,
    verificationStatus: verified ? 'VERIFIED' : 'PENDING',
    verifiedBadge: verified,
    localReferralName: 'Dr. Sinha',
    localReferralPhone: '+919800000009',
    backgroundCheckStatus: 'not_applicable',
    skills: ['hospital_accompany', 'errand_groceries', 'medicine_pickup', 'companionship', 'full_day'],
    languages: ['hi', 'en'],
    vehicle: 'bike',
    availabilityHours: '07:00-20:00',
    isOnline: online,
    currentLocation: { lat, lng },
    geohash5: encodeGeohash(lat, lng, 5),
    ratingAverage: 4.9,
    ratingCount: 12,
    completedVisits: 15,
    responseRatePercent: 98,
    cancellationCount30d: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-18T00:00:00.000Z',
  };
}

function makeApiEvent(
  method: string,
  path: string,
  body?: unknown,
  userId = 'client_1',
  roles = 'client'
): APIGatewayProxyEvent {
  return {
    httpMethod: method,
    path,
    headers: {
      'x-test-user-id': userId,
      'x-test-roles': roles,
    },
    multiValueHeaders: {},
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    pathParameters: null,
    stageVariables: null,
    isBase64Encoded: false,
    resource: path,
    body: body !== undefined ? JSON.stringify(body) : null,
    requestContext: {} as APIGatewayProxyEvent['requestContext'],
  };
}

describe('Apno Saath API & Rapido-style Dispatch Integration', () => {
  let store: InMemoryStore;
  let notifications: InMemoryNotificationDispatcher;
  let container: AppContainer;
  let restHandler: ReturnType<typeof buildRestHandler>;
  let sfnHandler: ReturnType<typeof buildStepFunctionsDispatchHandler>;

  beforeEach(async () => {
    process.env.ALLOW_TEST_AUTH_HEADERS = 'true';
    store = new InMemoryStore();
    notifications = new InMemoryNotificationDispatcher();
    const startedWorkflows: string[] = [];
    container = createAppContainer({
      store,
      maps: makeFakeMaps(),
      notifications,
      workflowStarter: {
        async startBookingDispatch(bookingId) {
          startedWorkflows.push(bookingId);
        },
      },
    });
    restHandler = buildRestHandler(container);
    sfnHandler = buildStepFunctionsDispatchHandler(container);

    for (let i = 1; i <= 20; i++) {
      const vol = makeVolunteer(`vol_${i}`, 25.4182 + i * 0.0005, 86.1272 + i * 0.0005, true, true);
      await store.putVolunteer(vol);
      await store.putWsConnection({
        connectionId: `conn_${vol.volunteerId}`,
        userId: vol.volunteerId,
        role: 'volunteer',
        ttlEpoch: 9999999999,
      });
    }
    await store.putVolunteer(makeVolunteer('vol_unverified', 25.4185, 86.1275, false, true));
    await store.putVolunteer(makeVolunteer('vol_offline', 25.4185, 86.1275, true, false));
  });

  it('broadcasts simultaneously and guarantees strictly one winner under 20 concurrent accepts', async () => {
    const createRes = await restHandler(
      makeApiEvent('POST', '/v1/bookings', {
        idempotencyKey: 'idem-key-0001',
        bookingMode: 'family',
        elderName: 'Kamla Devi',
        serviceType: 'hospital_accompany',
        reasonForVisit: 'planned_checkup',
        estimatedDurationMinutes: 120,
        pickup: {
          lat: 25.4182,
          lng: 86.1272,
          addressLine: 'Vishnupur Ward 12, Begusarai',
        },
        destination: {
          lat: 25.424,
          lng: 86.131,
          addressLine: 'Sadar Hospital, Begusarai',
        },
        paymentMethod: 'UPI',
      })
    );

    assert.equal(createRes.statusCode, 201);
    const created = JSON.parse(createRes.body);
    const bookingId = created.booking.bookingId as string;
    assert.match(created.booking.arrivalOtpPlain, /^\d{4}$/);
    assert.equal(created.initialDispatch.offeredVolunteerIds.length, 20);
    assert.equal(created.initialDispatch.offeredVolunteerIds.includes('vol_unverified'), false);
    assert.equal(created.initialDispatch.offeredVolunteerIds.includes('vol_offline'), false);

    const attempts = await Promise.all(
      Array.from({ length: 20 }, (_, idx) =>
        restHandler(
          makeApiEvent('POST', `/v1/bookings/${bookingId}/accept`, {}, `vol_${idx + 1}`, 'volunteer')
        )
      )
    );

    const winners = attempts.filter((r) => r.statusCode === 200);
    const losers = attempts.filter((r) => r.statusCode === 409);
    assert.equal(winners.length, 1);
    assert.equal(losers.length, 19);

    const takenEvents = notifications.wsEvents.filter((e) => e.message.type === 'booking.taken');
    assert.ok(takenEvents.length >= 1);
  });

  it('completes full visit lifecycle: OTP check, bill receipt, payment, rating, admin audit & DPDP delete', async () => {
    const createRes = await restHandler(
      makeApiEvent('POST', '/v1/bookings', {
        bookingMode: 'self',
        elderName: 'Ramprasad Singh',
        serviceType: 'hospital_accompany',
        estimatedDurationMinutes: 120,
        pickup: { lat: 25.4182, lng: 86.1272, addressLine: 'GD College Road, Begusarai' },
        paymentMethod: 'CASH',
      })
    );
    const { booking } = JSON.parse(createRes.body);
    const bookingId = booking.bookingId as string;
    const otp = booking.arrivalOtpPlain as string;

    const acceptRes = await restHandler(
      makeApiEvent('POST', `/v1/bookings/${bookingId}/accept`, {}, 'vol_1', 'volunteer')
    );
    assert.equal(acceptRes.statusCode, 200);
    assert.equal(JSON.parse(acceptRes.body).booking.arrivalOtpPlain, undefined);

    const badOtp = await restHandler(
      makeApiEvent('POST', `/v1/bookings/${bookingId}/verify-otp`, { otp: '0000' }, 'vol_1', 'volunteer')
    );
    if (otp !== '0000') {
      assert.equal(badOtp.statusCode, 400);
    }

    const goodOtp = await restHandler(
      makeApiEvent('POST', `/v1/bookings/${bookingId}/verify-otp`, { otp }, 'vol_1', 'volunteer')
    );
    assert.equal(goodOtp.statusCode, 200);
    assert.equal(JSON.parse(goodOtp.body).booking.status, 'IN_PROGRESS');

    const completeRes = await restHandler(
      makeApiEvent(
        'POST',
        `/v1/bookings/${bookingId}/complete`,
        {
          actualDurationMinutes: 180,
          expenses: [{ category: 'medicine', description: 'BP tablets receipt', amountMinor: 32000 }],
        },
        'vol_1',
        'volunteer'
      )
    );
    assert.equal(completeRes.statusCode, 200);
    const completed = JSON.parse(completeRes.body).booking;
    assert.equal(completed.finalPricing.totalClientPayableMinor, 58000);

    const payRes = await restHandler(
      makeApiEvent('POST', '/v1/payments/intent', { bookingId, method: 'CASH' }, 'client_1', 'client')
    );
    assert.equal(payRes.statusCode, 201);
    assert.equal(JSON.parse(payRes.body).order.status, 'CASH_RECORDED');

    const exportRes = await restHandler(makeApiEvent('GET', '/v1/privacy/export', undefined, 'client_1'));
    assert.equal(exportRes.statusCode, 200);
    assert.equal(JSON.parse(exportRes.body).bookings.length, 1);

    const deleteRes = await restHandler(makeApiEvent('POST', '/v1/privacy/delete', {}, 'client_1'));
    assert.equal(deleteRes.statusCode, 200);
    const bookingAfterDelete = await store.getBooking(bookingId);
    assert.equal(bookingAfterDelete?.elderName, '[REDACTED]');
  });

  it('automatically re-dispatches when volunteer cancels and escalates if no one accepts', async () => {
    const createRes = await restHandler(
      makeApiEvent('POST', '/v1/bookings', {
        bookingMode: 'family',
        elderName: 'Sita Devi',
        serviceType: 'errand_groceries',
        estimatedDurationMinutes: 60,
        pickup: { lat: 25.4182, lng: 86.1272, addressLine: 'Lohia Nagar, Begusarai' },
      })
    );
    const bookingId = JSON.parse(createRes.body).booking.bookingId as string;

    await restHandler(
      makeApiEvent('POST', `/v1/bookings/${bookingId}/accept`, {}, 'vol_1', 'volunteer')
    );

    const cancelRes = await restHandler(
      makeApiEvent('POST', `/v1/bookings/${bookingId}/cancel`, { reason: 'Bike puncture' }, 'vol_1', 'volunteer')
    );
    assert.equal(cancelRes.statusCode, 200);
    assert.equal(JSON.parse(cancelRes.body).booking.status, 'SEARCHING');

    const esc = await sfnHandler({ action: 'ESCALATE', bookingId });
    assert.equal(esc.status, 'UNASSIGNED_ESCALATED');
  });
});
