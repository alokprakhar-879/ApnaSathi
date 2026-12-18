import type {
  AuditLogEntry,
  Booking,
  BookingStatus,
  GeoPoint,
  HealthNeedsProfile,
  RatingRecord,
  ReportDispute,
  UserProfile,
  VolunteerProfile,
  VolunteerVerificationStatus,
  ZonePricingConfig,
} from '@apno-saath/core';

export interface WsConnectionRecord {
  connectionId: string;
  userId: string;
  role: string;
  countryCode?: string;
  geohash5?: string;
  ttlEpoch: number;
}

export interface ChatMessageRecord {
  msgId: string;
  bookingId: string;
  senderId: string;
  senderRole: string;
  text: string;
  timestamp: string;
}

export interface PaymentRecord {
  paymentId: string;
  bookingId: string;
  clientUserId: string;
  volunteerId?: string;
  provider: string;
  providerOrderId: string;
  amountMinor: number;
  currency: string;
  status: string;
  createdAt: string;
}

export interface ApnoSaathStore {
  // Idempotency & uniqueness locks
  acquireIdempotencyKey(userId: string, key: string, bookingId: string): Promise<string | null>;
  claimGovIdHash(govIdHash: string, volunteerId: string): Promise<boolean>;

  // Users & Health profiles
  getUser(userId: string): Promise<UserProfile | null>;
  putUser(user: UserProfile): Promise<void>;
  getHealthProfile(elderId: string): Promise<HealthNeedsProfile | null>;
  putHealthProfile(profile: HealthNeedsProfile): Promise<void>;
  deleteHealthProfile(elderId: string): Promise<void>;

  // Volunteers
  getVolunteer(volunteerId: string): Promise<VolunteerProfile | null>;
  putVolunteer(volunteer: VolunteerProfile): Promise<void>;
  updateVolunteerLocationAndOnline(
    volunteerId: string,
    isOnline: boolean,
    location?: GeoPoint,
    geohash5?: string
  ): Promise<VolunteerProfile>;
  updateVolunteerVerification(
    volunteerId: string,
    status: VolunteerVerificationStatus
  ): Promise<VolunteerProfile>;
  queryOnlineVolunteersInGeohashes(
    countryCode: string,
    geohashes: string[]
  ): Promise<VolunteerProfile[]>;
  listVolunteersByStatus(status: VolunteerVerificationStatus): Promise<VolunteerProfile[]>;

  // Bookings & Atomic First-Accept
  putBooking(booking: Booking): Promise<void>;
  getBooking(bookingId: string): Promise<Booking | null>;
  atomicAcceptBooking(params: {
    bookingId: string;
    volunteer: VolunteerProfile;
    nowIso: string;
  }): Promise<Booking>;
  updateBooking(booking: Booking): Promise<void>;
  listBookingsForClient(clientUserId: string): Promise<Booking[]>;
  listBookingsForVolunteer(volunteerId: string): Promise<Booking[]>;
  listBookingsByStatus(countryCode: string, status: BookingStatus): Promise<Booking[]>;
  listDueScheduledBookings(nowIso: string): Promise<Booking[]>;

  // Chat, Ratings, Reports, Payments
  appendChatMessage(msg: ChatMessageRecord): Promise<void>;
  listChatMessages(bookingId: string): Promise<ChatMessageRecord[]>;
  putRating(rating: RatingRecord): Promise<void>;
  putReport(report: ReportDispute): Promise<void>;
  listReports(): Promise<ReportDispute[]>;
  updateReportStatus(
    reportId: string,
    status: ReportDispute['status'],
    adminNotes?: string
  ): Promise<ReportDispute>;
  putPayment(payment: PaymentRecord): Promise<void>;
  listPaymentsForVolunteer(volunteerId: string): Promise<PaymentRecord[]>;

  // Config & Audit
  getZoneConfig(countryCode: string, zoneId: string): Promise<ZonePricingConfig>;
  putZoneConfig(config: ZonePricingConfig): Promise<void>;
  appendAuditLog(entry: AuditLogEntry): Promise<void>;
  listAuditLogs(yearMonth: string): Promise<AuditLogEntry[]>;

  // WebSocket connections
  putWsConnection(conn: WsConnectionRecord): Promise<void>;
  deleteWsConnection(connectionId: string): Promise<void>;
  getWsConnectionsForUsers(userIds: string[]): Promise<string[]>;

  // Privacy export & delete
  exportUserData(userId: string): Promise<Record<string, unknown>>;
  deleteUserData(userId: string): Promise<void>;
}
