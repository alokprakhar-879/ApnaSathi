import type {
  BookingStatus,
  HealthNeedsProfile,
  ServiceType,
  VolunteerSharedHealthSummary,
} from '../domain/types.js';

const ACTIVE_VOLUNTEER_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'ACCEPTED',
  'ON_THE_WAY',
  'ARRIVED',
  'IN_PROGRESS',
]);

/**
 * Enforces DPDP Act 2023 & GDPR data minimisation:
 * - Never exposes health profile before a volunteer accepts, or after visit completion.
 * - Requires explicit user consent (`consentGranted === true`).
 * - Shares only visit-relevant fields (never full medication lists for grocery errands).
 */
export function projectHealthForVolunteer(params: {
  bookingStatus: BookingStatus;
  serviceType: ServiceType;
  elderName: string;
  profile: HealthNeedsProfile | null | undefined;
}): VolunteerSharedHealthSummary | null {
  const { bookingStatus, serviceType, elderName, profile } = params;
  if (!profile || !profile.consentGranted) {
    return null;
  }
  if (!ACTIVE_VOLUNTEER_STATUSES.has(bookingStatus)) {
    return null;
  }

  const elderFirstName = elderName.trim().split(/\s+/)[0] || 'Elder';
  const includeMedicalContext =
    serviceType === 'hospital_accompany' || serviceType === 'medicine_pickup';

  return {
    elderFirstName,
    age: profile.age,
    mobilityNeed: profile.mobilityNeed,
    preferredLanguages: profile.preferredLanguages,
    allergies: includeMedicalContext ? profile.allergies : undefined,
    preferredDoctorOrHospital: includeMedicalContext
      ? profile.preferredDoctorOrHospital
      : undefined,
    notesForVolunteer: profile.notesForVolunteer,
    emergencyContactName: profile.emergencyContacts[0]?.name,
  };
}
