import { getContainer, type AppContainer } from './runtime.js';

export interface StepFunctionsDispatchInput {
  action: 'DISPATCH_WAVE' | 'CHECK_STATUS' | 'ESCALATE';
  bookingId: string;
  waveIndex?: number;
  waveTimeoutSeconds?: number;
}

export interface StepFunctionsDispatchOutput {
  bookingId: string;
  status: string;
  waveIndex: number;
  waveTimeoutSeconds: number;
  shouldContinue: boolean;
  hasMoreWaves: boolean;
}

export function buildStepFunctionsDispatchHandler(containerOverride?: AppContainer) {
  return async (input: StepFunctionsDispatchInput): Promise<StepFunctionsDispatchOutput> => {
    const container = containerOverride ?? getContainer();
    const { store, dispatch } = container;
    const waveIndex = input.waveIndex ?? 0;

    if (input.action === 'ESCALATE') {
      const booking = await dispatch.escalateUnaccepted(input.bookingId);
      return {
        bookingId: input.bookingId,
        status: booking.status,
        waveIndex,
        waveTimeoutSeconds: input.waveTimeoutSeconds ?? 45,
        shouldContinue: false,
        hasMoreWaves: false,
      };
    }

    const booking = await store.getBooking(input.bookingId);
    if (!booking || booking.status !== 'SEARCHING') {
      return {
        bookingId: input.bookingId,
        status: booking?.status ?? 'NOT_FOUND',
        waveIndex,
        waveTimeoutSeconds: input.waveTimeoutSeconds ?? 45,
        shouldContinue: false,
        hasMoreWaves: false,
      };
    }

    const zone = await store.getZoneConfig(booking.countryCode, booking.zoneId);
    const maxWaves = zone.dispatchRadiiKm.length;

    if (input.action === 'DISPATCH_WAVE') {
      await dispatch.runDispatchWave(input.bookingId, waveIndex);
    }

    const nextWave = input.action === 'DISPATCH_WAVE' ? waveIndex + 1 : waveIndex;
    return {
      bookingId: input.bookingId,
      status: booking.status,
      waveIndex: nextWave,
      waveTimeoutSeconds: zone.waveTimeoutSeconds,
      shouldContinue: booking.status === 'SEARCHING',
      hasMoreWaves: nextWave < maxWaves,
    };
  };
}

export const handler = buildStepFunctionsDispatchHandler();
