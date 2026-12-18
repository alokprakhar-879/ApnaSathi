import type { CountryEmergencyDirectory } from '../domain/types.js';

export const EMERGENCY_DIRECTORY: Record<string, CountryEmergencyDirectory> = {
  IN: {
    countryCode: 'IN',
    countryName: 'India',
    disclaimerKey: 'emergency.disclaimer',
    numbers: [
      { label: 'National Emergency (Police / Fire / Medical)', number: '112', category: 'general' },
      { label: 'Ambulance Helpline', number: '108', category: 'ambulance' },
      { label: 'Begusarai Sadar Hospital Helpdesk', number: '06243-222200', category: 'local_hospital' },
    ],
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    disclaimerKey: 'emergency.disclaimer',
    numbers: [{ label: 'Emergency Services', number: '911', category: 'general' }],
  },
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    disclaimerKey: 'emergency.disclaimer',
    numbers: [
      { label: 'Life-threatening Emergency', number: '999', category: 'general' },
      { label: 'NHS Urgent Medical Advice', number: '111', category: 'ambulance' },
    ],
  },
  AE: {
    countryCode: 'AE',
    countryName: 'United Arab Emirates',
    disclaimerKey: 'emergency.disclaimer',
    numbers: [
      { label: 'Police / General Emergency', number: '999', category: 'general' },
      { label: 'Ambulance', number: '998', category: 'ambulance' },
    ],
  },
  SG: {
    countryCode: 'SG',
    countryName: 'Singapore',
    disclaimerKey: 'emergency.disclaimer',
    numbers: [
      { label: 'Ambulance & Fire', number: '995', category: 'ambulance' },
      { label: 'Police', number: '999', category: 'general' },
    ],
  },
};

export function getEmergencyNumbersForCountry(countryCode: string): CountryEmergencyDirectory {
  const normalized = countryCode.toUpperCase();
  return EMERGENCY_DIRECTORY[normalized] ?? EMERGENCY_DIRECTORY.IN!;
}
