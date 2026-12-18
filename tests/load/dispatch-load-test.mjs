/**
 * Dispatch Concurrency & Latency Load Test
 * Simulates 50 bookings each raced by 25 concurrent online volunteers (1,250 concurrent accept attempts).
 * Verifies 0 double-assignments and measures p95 latency.
 */
import { performance } from 'node:perf_hooks';
import { encodeGeohash } from '../../packages/core/dist/index.js';
import {
  buildRestHandler,
  createAppContainer,
  InMemoryNotificationDispatcher,
  InMemoryStore,
} from '../../services/api/dist/index.js';

process.env.ALLOW_TEST_AUTH_HEADERS = 'true';

function apiEvent(method, path, body, userId, roles) {
  return {
    httpMethod: method,
    path,
    headers: { 'x-test-user-id': userId, 'x-test-roles': roles },
    body: body ? JSON.stringify(body) : null,
    requestContext: {},
  };
}

async function run() {
  const store = new InMemoryStore();
  const notifications = new InMemoryNotificationDispatcher();
  const container = createAppContainer({
    store,
    notifications,
    maps: {
      async autocompletePlaces() {
        return [];
      },
      async geocodeAddress() {
        return { lat: 25.4182, lng: 86.1272 };
      },
      async computeShortlistEtas(_p, candidates) {
        return new Map(
          candidates.map((c) => [
            c.volunteerId,
            { volunteerId: c.volunteerId, distanceKm: 1.5, etaMinutes: 6, source: 'google_routes' },
          ])
        );
      },
    },
    workflowStarter: {
      async startBookingDispatch() {},
    },
  });

  const handler = buildRestHandler(container);
  const VOLUNTEER_COUNT = 25;
  const BOOKING_COUNT = 50;

  for (let i = 1; i <= VOLUNTEER_COUNT; i++) {
    await store.putVolunteer({
      volunteerId: `load_vol_${i}`,
      userId: `load_vol_${i}`,
      fullName: `Load Volunteer ${i}`,
      phoneE164: '+919800000000',
      countryCode: 'IN',
      zoneId: 'IN-BIHAR-BEGUSARAI',
      ageConfirmed18Plus: true,
      verificationStatus: 'VERIFIED',
      verifiedBadge: true,
      localReferralName: 'Ref',
      localReferralPhone: '+919800000001',
      backgroundCheckStatus: 'passed',
      skills: ['hospital_accompany', 'errand_groceries'],
      languages: ['hi'],
      vehicle: 'bike',
      availabilityHours: '08:00-20:00',
      isOnline: true,
      currentLocation: { lat: 25.4182, lng: 86.1272 },
      geohash5: encodeGeohash(25.4182, 86.1272, 5),
      ratingAverage: 4.9,
      ratingCount: 10,
      completedVisits: 10,
      responseRatePercent: 99,
      cancellationCount30d: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  const latenciesMs = [];
  let totalWinners = 0;
  let totalConflicts = 0;

  for (let b = 0; b < BOOKING_COUNT; b++) {
    const t0 = performance.now();
    const createRes = await handler(
      apiEvent(
        'POST',
        '/v1/bookings',
        {
          bookingMode: 'family',
          elderName: `Elder ${b}`,
          serviceType: 'hospital_accompany',
          estimatedDurationMinutes: 120,
          pickup: { lat: 25.4182, lng: 86.1272, addressLine: 'Vishnupur, Begusarai' },
        },
        `client_${b}`,
        'family'
      )
    );
    latenciesMs.push(performance.now() - t0);
    const { booking } = JSON.parse(createRes.body);

    const results = await Promise.all(
      Array.from({ length: VOLUNTEER_COUNT }, (_, idx) => {
        const s = performance.now();
        return handler(
          apiEvent('POST', `/v1/bookings/${booking.bookingId}/accept`, {}, `load_vol_${idx + 1}`, 'volunteer')
        ).then((res) => {
          latenciesMs.push(performance.now() - s);
          return res;
        });
      })
    );

    const winners = results.filter((r) => r.statusCode === 200).length;
    const conflicts = results.filter((r) => r.statusCode === 409).length;
    if (winners !== 1) {
      throw new Error(`Invariant violation on booking ${booking.bookingId}: winners=${winners}`);
    }
    totalWinners += winners;
    totalConflicts += conflicts;
  }

  latenciesMs.sort((a, b) => a - b);
  const p95 = latenciesMs[Math.floor(latenciesMs.length * 0.95)] ?? 0;

  console.log(
    JSON.stringify(
      {
        bookingsTested: BOOKING_COUNT,
        concurrentAcceptAttempts: BOOKING_COUNT * VOLUNTEER_COUNT,
        totalWinners,
        totalConflicts,
        p95LatencyMs: Number(p95.toFixed(2)),
      },
      null,
      2
    )
  );

  if (p95 >= 500) {
    throw new Error(`p95 latency exceeded 500ms budget: ${p95}ms`);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
