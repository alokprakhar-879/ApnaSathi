import {
  calculatePriceBreakdown,
  DEFAULT_BIHAR_ZONE_CONFIG,
  encodeGeohash,
  getEmergencyNumbersForCountry,
  type AuditLogEntry,
  type Booking,
  type CountryEmergencyDirectory,
  type ElderProfile,
  type HealthNeedsProfile,
  type PaymentMethod,
  type PlaceLocation,
  type ReasonForVisit,
  type ReportDispute,
  type ServiceType,
  type VolunteerProfile,
  type ZonePricingConfig,
} from '@apno-saath/core';

export interface BegusaraiPresetPlace extends PlaceLocation {
  labelHi: string;
}

export const BEGUSARAI_PRESET_PLACES: BegusaraiPresetPlace[] = [
  {
    addressLine: 'Vishnupur Ward 12, near GD College, Begusarai',
    labelHi: 'विष्णुपुर वार्ड 12, जीडी कॉलेज के पास, बेगूसराय',
    lat: 25.4182,
    lng: 86.1272,
    placeId: 'begusarai_vishnupur',
  },
  {
    addressLine: 'Sadar Hospital, Kachahari Road, Begusarai',
    labelHi: 'सदर अस्पताल, कचहरी रोड, बेगूसराय',
    lat: 25.4215,
    lng: 86.1328,
    placeId: 'begusarai_sadar_hospital',
  },
  {
    addressLine: 'Alexia Hospital & Trauma Centre, NH-31, Begusarai',
    labelHi: 'एलेक्सिया अस्पताल, NH-31, बेगूसराय',
    lat: 25.4281,
    lng: 86.1195,
    placeId: 'begusarai_alexia',
  },
  {
    addressLine: 'Lohia Nagar Village Post Office, Begusarai',
    labelHi: 'लोहिया नगर डाकघर, बेगूसराय',
    lat: 25.4126,
    lng: 86.1404,
    placeId: 'begusarai_lohia_nagar',
  },
  {
    addressLine: 'Barauni Junction / Refinery Township Market',
    labelHi: 'बरौनी जंक्शन / रिफाइनरी मार्केट',
    lat: 25.4694,
    lng: 86.0268,
    placeId: 'begusarai_barauni',
  },
];

export const SEED_ELDERS: ElderProfile[] = [
  {
    elderId: 'elder_kamla',
    familyUserId: 'user_family_rohit',
    fullName: 'Kamla Devi',
    age: 74,
    phoneE164: '+919800011223',
    preferredLanguage: 'hi',
    homeLocation: BEGUSARAI_PRESET_PLACES[0],
    createdAt: '2026-11-10T08:00:00.000Z',
    updatedAt: '2026-12-18T08:00:00.000Z',
  },
  {
    elderId: 'elder_ramprasad',
    familyUserId: 'user_family_rohit',
    fullName: 'Ramprasad Singh',
    age: 79,
    phoneE164: '+919800044556',
    preferredLanguage: 'hi',
    homeLocation: BEGUSARAI_PRESET_PLACES[3],
    createdAt: '2026-11-15T08:00:00.000Z',
    updatedAt: '2026-12-18T08:00:00.000Z',
  },
];

export const SEED_HEALTH_PROFILES: Record<string, HealthNeedsProfile> = {
  elder_kamla: {
    elderId: 'elder_kamla',
    ownerUserId: 'user_family_rohit',
    consentGranted: true,
    consentGrantedAt: '2026-12-01T09:00:00.000Z',
    consentVersion: '2026-01',
    age: 74,
    mobilityNeed: 'walker',
    preferredLanguages: ['hi'],
    allergies: 'Penicillin',
    regularMedicines: 'Amlodipine 5mg (morning), Metformin 500mg',
    preferredDoctorOrHospital: 'Dr. A. K. Jha — Sadar Hospital OPD',
    emergencyContacts: [
      { name: 'Rohit Kumar (Son, Bengaluru)', relation: 'Son', phoneE164: '+919900011122' },
    ],
    notesForVolunteer: 'Needs ground-floor wheelchair or walker support at hospital gate.',
    updatedAt: '2026-12-18T08:00:00.000Z',
  },
};

export const SEED_VOLUNTEERS: VolunteerProfile[] = [
  {
    volunteerId: 'vol_aman',
    userId: 'vol_aman',
    fullName: 'Aman Kumar (GD College B.Sc)',
    phoneE164: '+919835011101',
    countryCode: 'IN',
    zoneId: 'IN-BIHAR-BEGUSARAI',
    ageConfirmed18Plus: true,
    verificationStatus: 'VERIFIED',
    verifiedBadge: true,
    govIdType: 'aadhaar_masked',
    govIdLast4: '4821',
    localReferralName: 'Prof. R. K. Verma (GD College)',
    localReferralPhone: '+919431022211',
    backgroundCheckStatus: 'passed',
    skills: ['hospital_accompany', 'medicine_pickup', 'errand_groceries', 'companionship', 'full_day'],
    languages: ['hi', 'en'],
    vehicle: 'bike',
    availabilityHours: '07:00 - 20:00',
    isOnline: true,
    currentLocation: { lat: 25.4195, lng: 86.1291 },
    geohash5: encodeGeohash(25.4195, 86.1291, 5),
    ratingAverage: 4.92,
    ratingCount: 38,
    completedVisits: 41,
    responseRatePercent: 97,
    cancellationCount30d: 0,
    createdAt: '2026-10-05T08:00:00.000Z',
    updatedAt: '2026-12-18T08:00:00.000Z',
  },
  {
    volunteerId: 'vol_priya',
    userId: 'vol_priya',
    fullName: 'Priya Kumari (Nursing Graduate)',
    phoneE164: '+919835011102',
    countryCode: 'IN',
    zoneId: 'IN-BIHAR-BEGUSARAI',
    ageConfirmed18Plus: true,
    verificationStatus: 'VERIFIED',
    verifiedBadge: true,
    govIdType: 'voter_id',
    govIdLast4: '9103',
    localReferralName: 'Dr. Meena Sinha',
    localReferralPhone: '+919431022215',
    backgroundCheckStatus: 'passed',
    skills: ['hospital_accompany', 'companionship', 'medicine_pickup', 'full_day'],
    languages: ['hi', 'en'],
    vehicle: 'none',
    availabilityHours: '08:00 - 19:00',
    isOnline: true,
    currentLocation: { lat: 25.4162, lng: 86.1255 },
    geohash5: encodeGeohash(25.4162, 86.1255, 5),
    ratingAverage: 4.97,
    ratingCount: 54,
    completedVisits: 56,
    responseRatePercent: 99,
    cancellationCount30d: 0,
    createdAt: '2026-09-20T08:00:00.000Z',
    updatedAt: '2026-12-18T08:00:00.000Z',
  },
  {
    volunteerId: 'vol_saurabh_pending',
    userId: 'vol_saurabh_pending',
    fullName: 'Saurabh Paswan (Pending Verification)',
    phoneE164: '+919835011199',
    countryCode: 'IN',
    zoneId: 'IN-BIHAR-BEGUSARAI',
    ageConfirmed18Plus: true,
    verificationStatus: 'PENDING',
    verifiedBadge: false,
    govIdType: 'pan',
    govIdLast4: '772K',
    govIdS3Key: 'uploads/vol_saurabh_pending/pan-id.jpg',
    selfieS3Key: 'uploads/vol_saurabh_pending/selfie.jpg',
    localReferralName: 'Mukhiya S. Paswan',
    localReferralPhone: '+919431099887',
    backgroundCheckStatus: 'pending',
    skills: ['errand_groceries', 'medicine_pickup'],
    languages: ['hi'],
    vehicle: 'bicycle',
    availabilityHours: '09:00 - 18:00',
    isOnline: false,
    currentLocation: { lat: 25.413, lng: 86.137 },
    geohash5: encodeGeohash(25.413, 86.137, 5),
    ratingAverage: 5.0,
    ratingCount: 0,
    completedVisits: 0,
    responseRatePercent: 100,
    cancellationCount30d: 0,
    createdAt: '2026-12-18T06:00:00.000Z',
    updatedAt: '2026-12-18T06:00:00.000Z',
  },
];

export const SEED_BOOKINGS: Booking[] = [
  {
    bookingId: 'bk_seed_completed_1',
    clientUserId: 'user_family_rohit',
    elderId: 'elder_kamla',
    elderName: 'Kamla Devi',
    bookingMode: 'family',
    countryCode: 'IN',
    zoneId: 'IN-BIHAR-BEGUSARAI',
    serviceType: 'hospital_accompany',
    reasonForVisit: 'planned_checkup',
    isScheduled: false,
    scheduledFor: '2026-12-17T09:30:00.000Z',
    estimatedDurationMinutes: 120,
    pickup: BEGUSARAI_PRESET_PLACES[0]!,
    destination: BEGUSARAI_PRESET_PLACES[1]!,
    status: 'COMPLETED',
    searchWave: 1,
    searchRadiusKm: 3,
    assignedVolunteerId: 'vol_priya',
    assignedVolunteerName: 'Priya Kumari (Nursing Graduate)',
    assignedVolunteerRating: 4.97,
    assignedVolunteerVerified: true,
    arrivalOtpPlain: '4829',
    arrivalOtpHash: 'seed-hash',
    otpVerifiedAt: '2026-12-17T09:42:00.000Z',
    startedAt: '2026-12-17T09:42:00.000Z',
    completedAt: '2026-12-17T11:50:00.000Z',
    pricingEstimate: calculatePriceBreakdown({
      zone: DEFAULT_BIHAR_ZONE_CONFIG,
      serviceType: 'hospital_accompany',
      durationMinutes: 120,
    }),
    finalPricing: calculatePriceBreakdown({
      zone: DEFAULT_BIHAR_ZONE_CONFIG,
      serviceType: 'hospital_accompany',
      durationMinutes: 130,
      expenses: [{ amountMinor: 28000 }],
    }),
    expenses: [
      {
        expenseId: 'exp_seed_1',
        category: 'medicine',
        description: 'BP & Sugar tablets (Sadar Pharmacy)',
        amountMinor: 28000,
        addedAt: '2026-12-17T11:30:00.000Z',
      },
    ],
    paymentMethod: 'UPI',
    paymentStatus: 'CAPTURED',
    timeline: [
      {
        status: 'SEARCHING',
        timestamp: '2026-12-17T09:30:00.000Z',
        actorId: 'user_family_rohit',
        actorRole: 'family',
        note: 'Broadcasted to 4 nearby verified volunteers',
      },
      {
        status: 'ACCEPTED',
        timestamp: '2026-12-17T09:30:14.000Z',
        actorId: 'vol_priya',
        actorRole: 'volunteer',
        note: 'Accepted in 14 seconds',
      },
      {
        status: 'IN_PROGRESS',
        timestamp: '2026-12-17T09:42:00.000Z',
        actorId: 'vol_priya',
        actorRole: 'volunteer',
        note: 'Arrival OTP verified',
      },
      {
        status: 'COMPLETED',
        timestamp: '2026-12-17T11:50:00.000Z',
        actorId: 'vol_priya',
        actorRole: 'volunteer',
        note: 'OPD checkup finished; medicines handed over safely.',
      },
    ],
    version: 4,
    createdAt: '2026-12-17T09:30:00.000Z',
    updatedAt: '2026-12-17T11:50:00.000Z',
  },
];

export const SEED_REPORTS: ReportDispute[] = [
  {
    reportId: 'rep_seed_1',
    bookingId: 'bk_seed_completed_1',
    reporterUserId: 'user_family_rohit',
    reporterRole: 'family',
    category: 'other',
    description: 'Receipt photo was slightly blurry on the pharmacy date stamp (resolved cleanly).',
    status: 'RESOLVED',
    adminNotes: 'Verified pharmacy total ₹280 with family and volunteer.',
    createdAt: '2026-12-17T12:10:00.000Z',
    updatedAt: '2026-12-17T12:40:00.000Z',
  },
];

export const SEED_AUDIT_LOGS: AuditLogEntry[] = [
  {
    auditId: 'aud_seed_1',
    timestamp: '2026-12-18T08:15:00.000Z',
    actorId: 'admin_1',
    actorRole: 'admin',
    action: 'VOLUNTEER_VERIFIED',
    targetType: 'volunteer',
    targetId: 'vol_priya',
  },
  {
    auditId: 'aud_seed_2',
    timestamp: '2026-12-17T09:31:00.000Z',
    actorId: 'vol_priya',
    actorRole: 'volunteer',
    action: 'VIEW_SHARED_HEALTH_SUMMARY',
    targetType: 'health_profile',
    targetId: 'elder_kamla',
  },
];

export interface CreateBookingFormPayload {
  bookingMode: 'self' | 'family';
  elderId: string;
  elderName: string;
  serviceType: ServiceType;
  reasonForVisit: ReasonForVisit;
  isScheduled: boolean;
  scheduledFor?: string;
  estimatedDurationMinutes: number;
  pickup: PlaceLocation;
  destination?: PlaceLocation;
  paymentMethod: PaymentMethod;
  notes?: string;
}

export function buildDemoBooking(
  payload: CreateBookingFormPayload,
  zone: ZonePricingConfig
): Booking {
  const nowIso = new Date().toISOString();
  const bookingId = `bk_${Math.random().toString(36).slice(2, 10)}`;
  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const pricingEstimate = calculatePriceBreakdown({
    zone,
    serviceType: payload.serviceType,
    durationMinutes: payload.estimatedDurationMinutes,
  });

  return {
    bookingId,
    clientUserId: 'user_family_rohit',
    elderId: payload.elderId,
    elderName: payload.elderName,
    bookingMode: payload.bookingMode,
    countryCode: zone.countryCode,
    zoneId: zone.zoneId,
    serviceType: payload.serviceType,
    reasonForVisit: payload.reasonForVisit,
    isScheduled: payload.isScheduled,
    scheduledFor: payload.scheduledFor ?? nowIso,
    estimatedDurationMinutes: payload.estimatedDurationMinutes,
    pickup: payload.pickup,
    destination: payload.destination,
    notes: payload.notes,
    status: 'SEARCHING',
    searchWave: 1,
    searchRadiusKm: zone.dispatchRadiiKm[0] ?? 3,
    arrivalOtpPlain: otp,
    arrivalOtpHash: `demo_${otp}`,
    pricingEstimate,
    expenses: [],
    paymentMethod: payload.paymentMethod,
    paymentStatus: 'PENDING',
    timeline: [
      {
        status: 'SEARCHING',
        timestamp: nowIso,
        actorId: 'user_family_rohit',
        actorRole: payload.bookingMode === 'family' ? 'family' : 'client',
        note: `Sent simultaneously to online verified volunteers within ${zone.dispatchRadiiKm[0] ?? 3} km`,
      },
    ],
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function getInitialEmergencyDirectory(countryCode = 'IN'): CountryEmergencyDirectory {
  return getEmergencyNumbersForCountry(countryCode);
}
