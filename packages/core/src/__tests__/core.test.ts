import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePriceBreakdown,
  DEFAULT_BIHAR_ZONE_CONFIG,
  encodeGeohash,
  formatMinorCurrency,
  getEmergencyNumbersForCountry,
  getMessages,
  getSearchGeohashCells,
  haversineDistanceKm,
  projectHealthForVolunteer,
  registerLocalePack,
  enMessages,
} from '../index.js';

describe('@apno-saath/core', () => {
  it('computes geohash cells and neighborhood for Begusarai Bihar', () => {
    const center = { lat: 25.4182, lng: 86.1272 };
    const hash = encodeGeohash(center.lat, center.lng, 5);
    assert.equal(hash.length, 5);

    const cells3km = getSearchGeohashCells(center, 3);
    assert.ok(cells3km.includes(hash));
    assert.equal(cells3km.length, 9);

    const cells8km = getSearchGeohashCells(center, 8);
    assert.ok(cells8km.length > 9);

    const dist = haversineDistanceKm(center, { lat: 25.435, lng: 86.145 });
    assert.ok(dist > 1 && dist < 4);
  });

  it('calculates exact minor-unit pricing for India Phase 1 defaults', () => {
    const errand = calculatePriceBreakdown({
      zone: DEFAULT_BIHAR_ZONE_CONFIG,
      serviceType: 'errand_groceries',
      durationMinutes: 45,
    });
    assert.equal(errand.totalClientPayableMinor, 8000);
    assert.equal(formatMinorCurrency(errand.totalClientPayableMinor, 'INR'), '₹80');

    const hospital3hr = calculatePriceBreakdown({
      zone: DEFAULT_BIHAR_ZONE_CONFIG,
      serviceType: 'hospital_accompany',
      durationMinutes: 180,
      expenses: [{ amountMinor: 42500 }],
    });
    assert.equal(hospital3hr.baseAmountMinor, 20000);
    assert.equal(hospital3hr.extraHoursAmountMinor, 6000);
    assert.equal(hospital3hr.actualExpensesMinor, 42500);
    assert.equal(hospital3hr.platformCommissionMinor, 0);
    assert.equal(hospital3hr.totalClientPayableMinor, 68500);
    assert.equal(hospital3hr.volunteerNetEarningMinor, 68500);

    const fullDay = calculatePriceBreakdown({
      zone: DEFAULT_BIHAR_ZONE_CONFIG,
      serviceType: 'full_day',
      durationMinutes: 480,
    });
    assert.equal(fullDay.totalClientPayableMinor, 60000);
  });

  it('enforces consent and data minimisation on health profile projection', () => {
    const profile = {
      elderId: 'elder-1',
      ownerUserId: 'fam-1',
      consentGranted: true,
      consentVersion: '2026-01',
      age: 74,
      mobilityNeed: 'walker' as const,
      preferredLanguages: ['hi'],
      allergies: 'Penicillin',
      regularMedicines: 'Metformin 500mg',
      preferredDoctorOrHospital: 'Sadar Hospital Begusarai',
      emergencyContacts: [{ name: 'Ravi Kumar', relation: 'Son', phoneE164: '+919800000001' }],
      notesForVolunteer: 'Speaks Hindi & Maithili',
      updatedAt: '2026-12-18T00:00:00Z',
    };

    assert.equal(
      projectHealthForVolunteer({
        bookingStatus: 'SEARCHING',
        serviceType: 'hospital_accompany',
        elderName: 'Kamla Devi',
        profile,
      }),
      null
    );

    const hospitalView = projectHealthForVolunteer({
      bookingStatus: 'ACCEPTED',
      serviceType: 'hospital_accompany',
      elderName: 'Kamla Devi',
      profile,
    });
    assert.ok(hospitalView !== null);
    assert.equal(hospitalView.allergies, 'Penicillin');
    assert.equal(hospitalView.elderFirstName, 'Kamla');

    const groceryView = projectHealthForVolunteer({
      bookingStatus: 'ACCEPTED',
      serviceType: 'errand_groceries',
      elderName: 'Kamla Devi',
      profile,
    });
    assert.equal(groceryView?.allergies, undefined);
    assert.equal(groceryView?.mobilityNeed, 'walker');

    assert.equal(
      projectHealthForVolunteer({
        bookingStatus: 'ACCEPTED',
        serviceType: 'hospital_accompany',
        elderName: 'Kamla Devi',
        profile: { ...profile, consentGranted: false },
      }),
      null
    );
  });

  it('supports Hindi, English, and dynamic RTL locale packs without code changes', () => {
    const hi = getMessages('hi');
    assert.equal(hi.dir, 'ltr');
    assert.equal(hi.t.brand.name, 'अपनो साथ');

    registerLocalePack('ur', 'rtl', enMessages);
    const ur = getMessages('ur');
    assert.equal(ur.dir, 'rtl');
  });

  it('returns India 112/108 without SOS wording', () => {
    const inDir = getEmergencyNumbersForCountry('IN');
    const nums = inDir.numbers.map((n) => n.number);
    assert.ok(nums.includes('112'));
    assert.ok(nums.includes('108'));
    assert.equal(JSON.stringify(inDir).toLowerCase().includes('sos'), false);
  });
});
