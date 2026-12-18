export type UserRole = 'client' | 'family' | 'volunteer' | 'admin';

export type BookingMode = 'self' | 'family';

export type ServiceType =
  | 'hospital_accompany'
  | 'medicine_pickup'
  | 'errand_groceries'
  | 'companionship'
  | 'full_day';

export type ReasonForVisit =
  | 'planned_checkup'
  | 'dialysis'
  | 'physiotherapy'
  | 'diagnostic_lab'
  | 'pharmacy_refill'
  | 'grocery_run'
  | 'bank_post_office'
  | 'social_companionship'
  | 'other';

export type BookingStatus =
  | 'SEARCHING'
  | 'ACCEPTED'
  | 'ON_THE_WAY'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED_BY_CLIENT'
  | 'CANCELLED_BY_VOLUNTEER'
  | 'UNASSIGNED_ESCALATED';

export type VolunteerVerificationStatus =
  | 'PENDING'
  | 'VERIFIED'
  | 'SUSPENDED'
  | 'REJECTED';

export type VehicleType = 'none' | 'bicycle' | 'bike' | 'car';

export type CurrencyCode = 'INR' | 'USD' | 'GBP' | 'AED' | 'SGD';

export type PaymentMethod = 'UPI' | 'CARD' | 'CASH';

export type PaymentProviderName = 'razorpay' | 'stripe' | 'cash';

export type PaymentStatus =
  | 'PENDING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'CASH_RECORDED'
  | 'FAILED'
  | 'REFUNDED';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface PlaceLocation extends GeoPoint {
  addressLine: string;
  landmark?: string;
  placeId?: string;
  geohash?: string;
}

export interface UserProfile {
  userId: string;
  email?: string;
  phoneE164?: string;
  phoneVerified: boolean;
  fullName: string;
  preferredLanguage: string;
  countryCode: string;
  roles: UserRole[];
  defaultMode: BookingMode;
  favouriteVolunteerIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface EmergencyContact {
  name: string;
  relation: string;
  phoneE164: string;
}

export interface HealthNeedsProfile {
  elderId: string;
  ownerUserId: string;
  consentGranted: boolean;
  consentGrantedAt?: string;
  consentVersion: string;
  age?: number;
  mobilityNeed?: 'none' | 'walking_stick' | 'walker' | 'wheelchair' | 'assistance_stairs';
  preferredLanguages: string[];
  allergies?: string;
  regularMedicines?: string;
  preferredDoctorOrHospital?: string;
  emergencyContacts: EmergencyContact[];
  notesForVolunteer?: string;
  updatedAt: string;
}

/**
 * Data-minimised health projection shared with the assigned volunteer ONLY after acceptance.
 */
export interface VolunteerSharedHealthSummary {
  elderFirstName: string;
  age?: number;
  mobilityNeed?: HealthNeedsProfile['mobilityNeed'];
  preferredLanguages: string[];
  allergies?: string;
  preferredDoctorOrHospital?: string;
  notesForVolunteer?: string;
  emergencyContactName?: string;
}

export interface ElderProfile {
  elderId: string;
  familyUserId: string;
  fullName: string;
  age?: number;
  phoneE164?: string;
  preferredLanguage: string;
  homeLocation?: PlaceLocation;
  createdAt: string;
  updatedAt: string;
}

export interface VolunteerProfile {
  volunteerId: string;
  userId: string;
  fullName: string;
  photoUrl?: string;
  phoneE164: string;
  countryCode: string;
  zoneId: string;
  ageConfirmed18Plus: boolean;
  verificationStatus: VolunteerVerificationStatus;
  verifiedBadge: boolean;
  govIdType?: 'aadhaar_masked' | 'pan' | 'voter_id' | 'passport' | 'driving_license';
  govIdLast4?: string;
  govIdS3Key?: string;
  selfieS3Key?: string;
  localReferralName: string;
  localReferralPhone: string;
  backgroundCheckStatus: 'not_applicable' | 'pending' | 'passed' | 'failed';
  skills: ServiceType[];
  languages: string[];
  vehicle: VehicleType;
  availabilityHours: string;
  isOnline: boolean;
  currentLocation?: GeoPoint;
  geohash5?: string;
  ratingAverage: number;
  ratingCount: number;
  completedVisits: number;
  responseRatePercent: number;
  cancellationCount30d: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseLineItem {
  expenseId: string;
  category: 'medicine' | 'groceries' | 'transport' | 'hospital_fee' | 'other';
  description: string;
  amountMinor: number;
  receiptS3Key?: string;
  addedAt: string;
}

export interface PriceBreakdown {
  currency: CurrencyCode;
  baseAmountMinor: number;
  includedMinutes: number;
  extraHourRateMinor: number;
  estimatedExtraHours: number;
  extraHoursAmountMinor: number;
  distanceSurchargeMinor: number;
  waitingChargeMinor: number;
  actualExpensesMinor: number;
  platformCommissionBps: number;
  platformCommissionMinor: number;
  taxBps: number;
  taxMinor: number;
  totalClientPayableMinor: number;
  volunteerNetEarningMinor: number;
}

export interface BookingTimelineEvent {
  status: BookingStatus;
  timestamp: string;
  actorId: string;
  actorRole: UserRole | 'system';
  note?: string;
}

export interface Booking {
  bookingId: string;
  clientUserId: string;
  elderId: string;
  elderName: string;
  bookingMode: BookingMode;
  countryCode: string;
  zoneId: string;
  serviceType: ServiceType;
  reasonForVisit?: ReasonForVisit;
  isScheduled: boolean;
  scheduledFor: string;
  estimatedDurationMinutes: number;
  pickup: PlaceLocation;
  destination?: PlaceLocation;
  notes?: string;
  status: BookingStatus;
  searchWave: number;
  searchRadiusKm: number;
  assignedVolunteerId?: string;
  assignedVolunteerName?: string;
  assignedVolunteerPhotoUrl?: string;
  assignedVolunteerRating?: number;
  assignedVolunteerVerified?: boolean;
  arrivalOtpPlain?: string; // Returned only to client/family owner; never exposed to volunteers before entry
  arrivalOtpHash: string;
  otpVerifiedAt?: string;
  startedAt?: string;
  completedAt?: string;
  pricingEstimate: PriceBreakdown;
  finalPricing?: PriceBreakdown;
  expenses: ExpenseLineItem[];
  paymentMethod?: PaymentMethod;
  paymentStatus: PaymentStatus;
  maskedCallSessionId?: string;
  timeline: BookingTimelineEvent[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ZonePricingRule {
  serviceType: ServiceType;
  baseAmountMinor: number;
  includedMinutes: number;
  extraHourRateMinor: number;
}

export interface ZonePricingConfig {
  countryCode: string;
  zoneId: string;
  zoneName: string;
  currency: CurrencyCode;
  dataResidencyRegion: string;
  center: GeoPoint;
  dispatchRadiiKm: number[];
  waveTimeoutSeconds: number;
  scheduledDispatchLeadMinutes: number;
  platformCommissionBps: number;
  taxBps: number;
  perKmAfterBaseMinor: number;
  baseDistanceKm: number;
  waitingPer15MinMinor: number;
  rules: Record<ServiceType, ZonePricingRule>;
  updatedAt: string;
}

export interface EmergencyNumberItem {
  label: string;
  number: string;
  category: 'general' | 'ambulance' | 'local_hospital';
}

export interface CountryEmergencyDirectory {
  countryCode: string;
  countryName: string;
  disclaimerKey: string;
  numbers: EmergencyNumberItem[];
}

export interface ReportDispute {
  reportId: string;
  bookingId: string;
  reporterUserId: string;
  reporterRole: UserRole;
  category:
    | 'safety_concern'
    | 'no_show'
    | 'overcharge_or_cash_dispute'
    | 'medical_advice_violation'
    | 'pin_password_request'
    | 'misconduct'
    | 'other';
  description: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'ESCALATED';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RatingRecord {
  bookingId: string;
  clientUserId: string;
  volunteerId: string;
  score: number;
  comment?: string;
  markFavourite: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  auditId: string;
  timestamp: string;
  actorId: string;
  actorRole: UserRole | 'system';
  action: string;
  targetType: 'volunteer' | 'booking' | 'health_profile' | 'user' | 'config' | 'report' | 'privacy';
  targetId: string;
  metadata?: Record<string, string | number | boolean>;
}
