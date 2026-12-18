import type { APIGatewayProxyWebsocketEventV2, APIGatewayProxyResult } from 'aws-lambda';
import { encodeGeohash } from '@apno-saath/core';
import { generateId } from '../lib/crypto.js';
import { getContainer, type AppContainer } from './runtime.js';

export function buildWsHandler(containerOverride?: AppContainer) {
  return async (event: APIGatewayProxyWebsocketEventV2): Promise<APIGatewayProxyResult> => {
    const container = containerOverride ?? getContainer();
    const { store, notifications } = container;
    const connectionId = event.requestContext.connectionId;
    const routeKey = event.requestContext.routeKey;

    if (routeKey === '$connect') {
      const qs = (event as unknown as { queryStringParameters?: Record<string, string> })
        .queryStringParameters;
      const userId = qs?.userId ?? 'anonymous';
      const role = qs?.role ?? 'client';
      const countryCode = qs?.countryCode ?? 'IN';
      await store.putWsConnection({
        connectionId,
        userId,
        role,
        countryCode,
        ttlEpoch: Math.floor(Date.now() / 1000) + 12 * 3600,
      });
      return { statusCode: 200, body: 'connected' };
    }

    if (routeKey === '$disconnect') {
      await store.deleteWsConnection(connectionId);
      return { statusCode: 200, body: 'disconnected' };
    }

    // $default message handling
    let msg: { action?: string; payload?: Record<string, unknown> } = {};
    try {
      msg = event.body ? JSON.parse(event.body) : {};
    } catch {
      return { statusCode: 400, body: 'Invalid JSON' };
    }

    if (msg.action === 'ping') {
      await notifications.sendToConnections([connectionId], {
        type: 'pong',
        payload: { ts: Date.now() },
      });
      return { statusCode: 200, body: 'pong' };
    }

    if (msg.action === 'location.update' && msg.payload) {
      const volunteerId = String(msg.payload.volunteerId ?? '');
      const lat = Number(msg.payload.lat);
      const lng = Number(msg.payload.lng);
      const bookingId = msg.payload.bookingId ? String(msg.payload.bookingId) : undefined;

      if (volunteerId && Number.isFinite(lat) && Number.isFinite(lng)) {
        const geohash5 = encodeGeohash(lat, lng, 5);
        await store.updateVolunteerLocationAndOnline(volunteerId, true, { lat, lng }, geohash5);

        if (bookingId) {
          const booking = await store.getBooking(bookingId);
          if (booking && booking.assignedVolunteerId === volunteerId) {
            const clientConns = await store.getWsConnectionsForUsers([booking.clientUserId]);
            await notifications.sendToConnections(clientConns, {
              type: 'booking.location',
              payload: { bookingId, lat, lng, timestamp: new Date().toISOString() },
            });
          }
        }
      }
      return { statusCode: 200, body: 'location_updated' };
    }

    if (msg.action === 'chat.send' && msg.payload) {
      const bookingId = String(msg.payload.bookingId ?? '');
      const senderId = String(msg.payload.senderId ?? '');
      const senderRole = String(msg.payload.senderRole ?? 'client');
      const text = String(msg.payload.text ?? '').slice(0, 500);
      if (!bookingId || !senderId || !text) {
        return { statusCode: 400, body: 'Missing chat fields' };
      }

      const booking = await store.getBooking(bookingId);
      if (!booking) return { statusCode: 404, body: 'Booking not found' };

      const record = {
        msgId: generateId('msg'),
        bookingId,
        senderId,
        senderRole,
        text,
        timestamp: new Date().toISOString(),
      };
      await store.appendChatMessage(record);

      const recipients = [booking.clientUserId, booking.assignedVolunteerId].filter(
        (id): id is string => Boolean(id)
      );
      const conns = await store.getWsConnectionsForUsers(recipients);
      await notifications.sendToConnections(conns, {
        type: 'booking.chat',
        payload: { ...record },
      });
      return { statusCode: 200, body: 'chat_sent' };
    }

    return { statusCode: 200, body: 'ok' };
  };
}

export const handler = buildWsHandler();
