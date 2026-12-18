import { z } from 'zod';

export const GeoPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const PlaceLocationSchema = GeoPointSchema.extend({
  addressLine: z.string().trim().min(3).max(300),
  landmark: z.string().trim().max(150).optional(),
  placeId: z.string().trim().max(200).optional(),
});

export const ServiceTypeSchema = z.enum([
  'hospital_accompany',
  'medicine_pickup',
  'errand_groceries',
  'companionship',
  'full_day',
]);

export const ReasonForVisitSchema = z.enum([
  'planned_checkup',
  'dialysis',
  'physiotherapy',
  'diagnostic_lab',
  'pharmacy_refill',
  'grocery_run',
  'bank_post_office',
  'social_companionship',
  'other',
]);

export const CreateBookingSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
  bookingMode: z.enum(['self', 'family']).default('self'),
  elderId: z.string().trim().min(1).max(64).optional(),
  elderName: z.string().trim().min(2).max(100),
  countryCode: z.string().trim().length(2).toUpperCase().default('IN'),
  zoneId: z.string().trim().min(2).max(64).default('IN-BIHAR-BEGUSARAI'),
  serviceType: ServiceTypeSchema,
  reasonForVisit: ReasonForVisitSchema.optional(),
  isScheduled: z.boolean().default(false),
  scheduledFor: z.string().datetime().optional(),
  estimatedDurationMinutes: z.number().int().min(30).max(720).default(120),
  pickup: PlaceLocationSchema,
  destination: PlaceLocationSchema.optional(),
  notes: z.string().trim().max(500).optional(),
  paymentMethod: z.enum(['UPI', 'CARD', 'CASH']).default('UPI'),
  preferredLanguage: z.string().trim().min(2).max(10).default('hi'),
});

export const VerifyOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{4}$/, 'OTP must be 4 digits'),
});

export const ExpenseLineItemInputSchema = z.object({
  category: z.enum(['medicine', 'groceries', 'transport', 'hospital_fee', 'other']),
  description: z.string().trim().min(2).max(200),
  amountMinor: z.number().int().min(0).max(5_000_000),
  receiptS3Key: z.string().trim().max(300).optional(),
});

export const CompleteVisitSchema = z.object({
  actualDurationMinutes: z.number().int().min(1).max(1440),
  waitingMinutes: z.number().int().min(0).max(480).default(0),
  expenses: z.array(ExpenseLineItemInputSchema).max(20).default([]),
  completionNotes: z.string().trim().max(500).optional(),
});

export const VolunteerOnboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phoneE164: z.string().trim().regex(/^\+[1-9]\d{6,14}$/, 'Must be E.164 phone number'),
  countryCode: z.string().trim().length(2).toUpperCase().default('IN'),
  zoneId: z.string().trim().min(2).max(64).default('IN-BIHAR-BEGUSARAI'),
  ageConfirmed18Plus: z.literal(true, {
    errorMap: () => ({ message: 'Volunteer must confirm age 18+' }),
  }),
  govIdType: z.enum(['aadhaar_masked', 'pan', 'voter_id', 'passport', 'driving_license']),
  govIdLast4: z.string().trim().regex(/^[A-Za-z0-9]{4}$/, 'Provide last 4 characters only'),
  govIdS3Key: z.string().trim().min(5).max(300),
  selfieS3Key: z.string().trim().min(5).max(300),
  localReferralName: z.string().trim().min(2).max(100),
  localReferralPhone: z.string().trim().regex(/^\+[1-9]\d{6,14}$/),
  skills: z.array(ServiceTypeSchema).min(1),
  languages: z.array(z.string().trim().min(2).max(10)).min(1),
  vehicle: z.enum(['none', 'bicycle', 'bike', 'car']),
  availabilityHours: z.string().trim().min(3).max(100),
});

export const HealthNeedsSchema = z.object({
  consentGranted: z.boolean(),
  consentVersion: z.string().trim().min(1).max(20).default('2026-01'),
  age: z.number().int().min(18).max(120).optional(),
  mobilityNeed: z
    .enum(['none', 'walking_stick', 'walker', 'wheelchair', 'assistance_stairs'])
    .optional(),
  preferredLanguages: z.array(z.string().trim().min(2).max(10)).default(['hi']),
  allergies: z.string().trim().max(300).optional(),
  regularMedicines: z.string().trim().max(400).optional(),
  preferredDoctorOrHospital: z.string().trim().max(200).optional(),
  emergencyContacts: z
    .array(
      z.object({
        name: z.string().trim().min(2).max(80),
        relation: z.string().trim().min(2).max(40),
        phoneE164: z.string().trim().regex(/^\+[1-9]\d{6,14}$/),
      })
    )
    .max(3)
    .default([]),
  notesForVolunteer: z.string().trim().max(400).optional(),
});

export const ReportProblemSchema = z.object({
  category: z.enum([
    'safety_concern',
    'no_show',
    'overcharge_or_cash_dispute',
    'medical_advice_violation',
    'pin_password_request',
    'misconduct',
    'other',
  ]),
  description: z.string().trim().min(10).max(1000),
});

export const RatingSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
  markFavourite: z.boolean().default(false),
});
