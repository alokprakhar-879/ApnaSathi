export const DynamoKeys = {
  userProfile: (userId: string) => ({ PK: `USER#${userId}`, SK: 'PROFILE' }),
  elderProfile: (familyUserId: string, elderId: string) => ({
    PK: `FAMILY#${familyUserId}`,
    SK: `ELDER#${elderId}`,
  }),
  healthProfile: (elderId: string) => ({
    PK: `ELDER#${elderId}`,
    SK: 'HEALTH_PROFILE',
  }),
  volunteerProfile: (volunteerId: string) => ({
    PK: `VOLUNTEER#${volunteerId}`,
    SK: 'PROFILE',
  }),
  volunteerGeoGsi1: (countryCode: string, geohash5: string, isOnline: boolean, volunteerId: string) => ({
    GSI1PK: `VOL_GEO#${countryCode.toUpperCase()}#${geohash5}`,
    GSI1SK: `ONLINE#${isOnline ? '1' : '0'}#${volunteerId}`,
  }),
  bookingMeta: (bookingId: string) => ({
    PK: `BOOKING#${bookingId}`,
    SK: 'META',
  }),
  bookingTimeline: (bookingId: string, timestamp: string, seq: number) => ({
    PK: `BOOKING#${bookingId}`,
    SK: `EVENT#${timestamp}#${String(seq).padStart(3, '0')}`,
  }),
  bookingChat: (bookingId: string, timestamp: string, msgId: string) => ({
    PK: `BOOKING#${bookingId}`,
    SK: `CHAT#${timestamp}#${msgId}`,
  }),
  bookingRating: (bookingId: string) => ({
    PK: `BOOKING#${bookingId}`,
    SK: 'RATING',
  }),
  bookingPayment: (bookingId: string, paymentId: string) => ({
    PK: `BOOKING#${bookingId}`,
    SK: `PAYMENT#${paymentId}`,
  }),
  zoneConfig: (countryCode: string, zoneId: string) => ({
    PK: `CONFIG#COUNTRY#${countryCode.toUpperCase()}`,
    SK: `ZONE#${zoneId}`,
  }),
  reportDispute: (reportId: string) => ({
    PK: `REPORT#${reportId}`,
    SK: 'META',
  }),
  wsConnection: (connectionId: string) => ({
    PK: `WS#${connectionId}`,
    SK: 'META',
  }),
  auditLog: (timestamp: string, auditId: string) => ({
    PK: `AUDIT#${timestamp.slice(0, 7)}`,
    SK: `${timestamp}#${auditId}`,
  }),
  idempotencyLock: (userId: string, key: string) => ({
    PK: `IDEM#${userId}#${key}`,
    SK: 'LOCK',
  }),
  govIdUniqueness: (govIdHash: string) => ({
    PK: `GOVID#${govIdHash}`,
    SK: 'LOCK',
  }),
};
