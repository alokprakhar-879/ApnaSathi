/**
 * Staging Seed Script for Begusarai, Bihar (Phase 1 MVP)
 * Usage: TABLE_NAME=apno-saath-staging-main AWS_REGION=ap-south-1 node scripts/seed-staging.mjs
 */
import { DEFAULT_BIHAR_ZONE_CONFIG, encodeGeohash } from '../packages/core/dist/index.js';
import { DynamoStore } from '../services/api/dist/index.js';

async function main() {
  const tableName = process.env.TABLE_NAME ?? 'apno-saath-staging-main';
  const store = new DynamoStore(tableName);

  console.log(`Seeding zone & sample volunteers into DynamoDB table: ${tableName}`);
  await store.putZoneConfig(DEFAULT_BIHAR_ZONE_CONFIG);

  const sampleVolunteers = [
    {
      volunteerId: 'vol_staging_aman',
      userId: 'vol_staging_aman',
      fullName: 'Aman Kumar (GD College)',
      phoneE164: '+919835011101',
      countryCode: 'IN',
      zoneId: 'IN-BIHAR-BEGUSARAI',
      ageConfirmed18Plus: true,
      verificationStatus: 'VERIFIED',
      verifiedBadge: true,
      govIdType: 'aadhaar_masked',
      govIdLast4: '4821',
      localReferralName: 'Prof. R. K. Verma',
      localReferralPhone: '+919431022211',
      backgroundCheckStatus: 'passed',
      skills: ['hospital_accompany', 'medicine_pickup', 'errand_groceries', 'companionship', 'full_day'],
      languages: ['hi', 'en'],
      vehicle: 'bike',
      availabilityHours: '07:00-20:00',
      isOnline: true,
      currentLocation: { lat: 25.4195, lng: 86.1291 },
      geohash5: encodeGeohash(25.4195, 86.1291, 5),
      ratingAverage: 4.92,
      ratingCount: 38,
      completedVisits: 41,
      responseRatePercent: 97,
      cancellationCount30d: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  for (const v of sampleVolunteers) {
    await store.putVolunteer(v);
  }
  console.log('Staging seed complete.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
