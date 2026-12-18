import type {
  CurrencyCode,
  ExpenseLineItem,
  PriceBreakdown,
  ServiceType,
  ZonePricingConfig,
} from '../domain/types.js';

export const DEFAULT_BIHAR_ZONE_CONFIG: ZonePricingConfig = {
  countryCode: 'IN',
  zoneId: 'IN-BIHAR-BEGUSARAI',
  zoneName: 'Begusarai Town & Nearby Villages (Bihar)',
  currency: 'INR',
  dataResidencyRegion: 'ap-south-1',
  center: { lat: 25.4182, lng: 86.1272 },
  dispatchRadiiKm: [3, 5, 8],
  waveTimeoutSeconds: 45,
  scheduledDispatchLeadMinutes: 45,
  platformCommissionBps: 0, // 0% at launch, configurable to 1000 (10%) later
  taxBps: 0, // GST on platform fee only
  perKmAfterBaseMinor: 1000, // ₹10/km beyond base distance
  baseDistanceKm: 3,
  waitingPer15MinMinor: 0,
  rules: {
    errand_groceries: {
      serviceType: 'errand_groceries',
      baseAmountMinor: 8000, // ₹80 per trip
      includedMinutes: 60,
      extraHourRateMinor: 4000,
    },
    medicine_pickup: {
      serviceType: 'medicine_pickup',
      baseAmountMinor: 8000, // ₹80 per trip
      includedMinutes: 60,
      extraHourRateMinor: 4000,
    },
    hospital_accompany: {
      serviceType: 'hospital_accompany',
      baseAmountMinor: 20000, // ₹200 for first 2 hours
      includedMinutes: 120,
      extraHourRateMinor: 6000, // ₹60 per extra hour
    },
    companionship: {
      serviceType: 'companionship',
      baseAmountMinor: 15000, // ₹150 for first 2 hours
      includedMinutes: 120,
      extraHourRateMinor: 5000,
    },
    full_day: {
      serviceType: 'full_day',
      baseAmountMinor: 60000, // ₹600 for up to 8 hours
      includedMinutes: 480,
      extraHourRateMinor: 7500,
    },
  },
  updatedAt: '2026-12-18T00:00:00.000Z',
};

export const GLOBAL_DEFAULT_ZONES: Record<string, ZonePricingConfig> = {
  'IN-BIHAR-BEGUSARAI': DEFAULT_BIHAR_ZONE_CONFIG,
  'US-NYC-QUEENS': {
    countryCode: 'US',
    zoneId: 'US-NYC-QUEENS',
    zoneName: 'Queens, New York',
    currency: 'USD',
    dataResidencyRegion: 'us-east-1',
    center: { lat: 40.7282, lng: -73.7949 },
    dispatchRadiiKm: [3, 6, 10],
    waveTimeoutSeconds: 45,
    scheduledDispatchLeadMinutes: 60,
    platformCommissionBps: 1000,
    taxBps: 0,
    perKmAfterBaseMinor: 150,
    baseDistanceKm: 4,
    waitingPer15MinMinor: 500,
    rules: {
      errand_groceries: {
        serviceType: 'errand_groceries',
        baseAmountMinor: 2000, // $20
        includedMinutes: 60,
        extraHourRateMinor: 1500,
      },
      medicine_pickup: {
        serviceType: 'medicine_pickup',
        baseAmountMinor: 2000,
        includedMinutes: 60,
        extraHourRateMinor: 1500,
      },
      hospital_accompany: {
        serviceType: 'hospital_accompany',
        baseAmountMinor: 5000, // $50 for 2 hrs
        includedMinutes: 120,
        extraHourRateMinor: 2200,
      },
      companionship: {
        serviceType: 'companionship',
        baseAmountMinor: 4000,
        includedMinutes: 120,
        extraHourRateMinor: 1800,
      },
      full_day: {
        serviceType: 'full_day',
        baseAmountMinor: 16000,
        includedMinutes: 480,
        extraHourRateMinor: 2500,
      },
    },
    updatedAt: '2026-12-18T00:00:00.000Z',
  },
};

export interface PriceCalculationInput {
  zone: ZonePricingConfig;
  serviceType: ServiceType;
  durationMinutes: number;
  distanceKm?: number;
  waitingMinutes?: number;
  expenses?: Pick<ExpenseLineItem, 'amountMinor'>[];
}

/**
 * Computes exact booking breakdown in integer minor units (no floats).
 */
export function calculatePriceBreakdown(input: PriceCalculationInput): PriceBreakdown {
  const rule = input.zone.rules[input.serviceType];
  if (!rule) {
    throw new Error(`No pricing rule found for serviceType=${input.serviceType}`);
  }

  const extraMinutes = Math.max(0, input.durationMinutes - rule.includedMinutes);
  const extraHours = extraMinutes > 0 ? Math.ceil(extraMinutes / 60) : 0;
  const extraHoursAmountMinor = extraHours * rule.extraHourRateMinor;

  const billableExtraKm =
    input.distanceKm && input.distanceKm > input.zone.baseDistanceKm
      ? Math.ceil(input.distanceKm - input.zone.baseDistanceKm)
      : 0;
  const distanceSurchargeMinor = billableExtraKm * input.zone.perKmAfterBaseMinor;

  const waitingBlocks =
    input.waitingMinutes && input.waitingMinutes > 0
      ? Math.ceil(input.waitingMinutes / 15)
      : 0;
  const waitingChargeMinor = waitingBlocks * input.zone.waitingPer15MinMinor;

  const serviceSubtotalMinor =
    rule.baseAmountMinor +
    extraHoursAmountMinor +
    distanceSurchargeMinor +
    waitingChargeMinor;

  const actualExpensesMinor = (input.expenses ?? []).reduce(
    (sum, item) => sum + Math.max(0, Math.trunc(item.amountMinor)),
    0
  );

  // Commission applies only to volunteer service fee, never to actual medicine/grocery receipts.
  const platformCommissionMinor = Math.round(
    (serviceSubtotalMinor * input.zone.platformCommissionBps) / 10_000
  );
  const taxMinor = Math.round((platformCommissionMinor * input.zone.taxBps) / 10_000);

  const totalClientPayableMinor = serviceSubtotalMinor + actualExpensesMinor + taxMinor;
  const volunteerNetEarningMinor =
    serviceSubtotalMinor - platformCommissionMinor + actualExpensesMinor;

  return {
    currency: input.zone.currency,
    baseAmountMinor: rule.baseAmountMinor,
    includedMinutes: rule.includedMinutes,
    extraHourRateMinor: rule.extraHourRateMinor,
    estimatedExtraHours: extraHours,
    extraHoursAmountMinor,
    distanceSurchargeMinor,
    waitingChargeMinor,
    actualExpensesMinor,
    platformCommissionBps: input.zone.platformCommissionBps,
    platformCommissionMinor,
    taxBps: input.zone.taxBps,
    taxMinor,
    totalClientPayableMinor,
    volunteerNetEarningMinor,
  };
}

const ZERO_DECIMAL_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  GBP: '£',
  AED: 'AED ',
  SGD: 'S$',
};

export function formatMinorCurrency(amountMinor: number, currency: CurrencyCode): string {
  const symbol = ZERO_DECIMAL_SYMBOLS[currency] ?? `${currency} `;
  const major = amountMinor / 100;
  const formatted = Number.isInteger(major) ? major.toString() : major.toFixed(2);
  return `${symbol}${formatted}`;
}
