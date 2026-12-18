import { getContainer, type AppContainer } from './runtime.js';

export function buildEventBridgeJobsHandler(containerOverride?: AppContainer) {
  return async (): Promise<{ dispatchedScheduledCount: number }> => {
    const container = containerOverride ?? getContainer();
    const { store, dispatch, workflowStarter, notifications } = container;

    const leadHorizonIso = new Date(Date.now() + 45 * 60 * 1000).toISOString();
    const dueBookings = await store.listDueScheduledBookings(leadHorizonIso);

    let count = 0;
    for (const booking of dueBookings) {
      if (booking.searchWave === 0) {
        await dispatch.runDispatchWave(booking.bookingId, 0);
        await workflowStarter.startBookingDispatch(booking.bookingId, 45);
        await notifications.sendPushToUser(
          booking.clientUserId,
          'Scheduled Help Dispatch Started',
          `Finding a nearby verified volunteer for ${booking.elderName}.`,
          { bookingId: booking.bookingId }
        );
        count += 1;
      }
    }

    return { dispatchedScheduledCount: count };
  };
}

export const handler = buildEventBridgeJobsHandler();
