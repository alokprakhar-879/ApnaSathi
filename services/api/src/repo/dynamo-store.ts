import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  DEFAULT_BIHAR_ZONE_CONFIG,
  DynamoKeys,
  type AuditLogEntry,
  type Booking,
  type BookingStatus,
  type GeoPoint,
  type HealthNeedsProfile,
  type RatingRecord,
  type ReportDispute,
  type UserProfile,
  type VolunteerProfile,
  type VolunteerVerificationStatus,
  type ZonePricingConfig,
} from '@apno-saath/core';
import { AppError } from '../lib/crypto.js';
import type {
  ApnoSaathStore,
  ChatMessageRecord,
  PaymentRecord,
  WsConnectionRecord,
} from './store.js';

export class DynamoStore implements ApnoSaathStore {
  private readonly ddb: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(tableName = process.env.TABLE_NAME ?? 'ApnoSaathMainTable') {
    const client = new DynamoDBClient({ region: process.env.AWS_REGION ?? 'ap-south-1' });
    this.ddb = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
    this.tableName = tableName;
  }

  async acquireIdempotencyKey(userId: string, key: string, bookingId: string): Promise<string | null> {
    const keys = DynamoKeys.idempotencyLock(userId, key);
    try {
      await this.ddb.send(
        new PutCommand({
          TableName: this.tableName,
          Item: {
            ...keys,
            bookingId,
            ttlEpoch: Math.floor(Date.now() / 1000) + 86400,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        })
      );
      return null;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        const existing = await this.ddb.send(
          new GetCommand({ TableName: this.tableName, Key: keys })
        );
        return (existing.Item?.bookingId as string | undefined) ?? null;
      }
      throw err;
    }
  }

  async claimGovIdHash(govIdHash: string, volunteerId: string): Promise<boolean> {
    const keys = DynamoKeys.govIdUniqueness(govIdHash);
    try {
      await this.ddb.send(
        new PutCommand({
          TableName: this.tableName,
          Item: { ...keys, volunteerId, createdAt: new Date().toISOString() },
          ConditionExpression: 'attribute_not_exists(PK) OR volunteerId = :vid',
          ExpressionAttributeValues: { ':vid': volunteerId },
        })
      );
      return true;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        return false;
      }
      throw err;
    }
  }

  async getUser(userId: string): Promise<UserProfile | null> {
    const res = await this.ddb.send(
      new GetCommand({ TableName: this.tableName, Key: DynamoKeys.userProfile(userId) })
    );
    return (res.Item as UserProfile | undefined) ?? null;
  }

  async putUser(user: UserProfile): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.userProfile(user.userId),
          ...user,
          GSI1PK: user.phoneE164 ? `PHONE#${user.phoneE164}` : undefined,
          GSI1SK: user.phoneE164 ? `USER#${user.userId}` : undefined,
          GSI3PK: `ROLE#${user.roles[0] ?? 'client'}`,
          GSI3SK: `CREATED#${user.createdAt}`,
        },
      })
    );
  }

  async getHealthProfile(elderId: string): Promise<HealthNeedsProfile | null> {
    const res = await this.ddb.send(
      new GetCommand({ TableName: this.tableName, Key: DynamoKeys.healthProfile(elderId) })
    );
    return (res.Item as HealthNeedsProfile | undefined) ?? null;
  }

  async putHealthProfile(profile: HealthNeedsProfile): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.healthProfile(profile.elderId),
          ...profile,
          GSI2PK: `HEALTH_OWNER#${profile.ownerUserId}`,
          GSI2SK: `ELDER#${profile.elderId}`,
        },
      })
    );
  }

  async deleteHealthProfile(elderId: string): Promise<void> {
    await this.ddb.send(
      new DeleteCommand({ TableName: this.tableName, Key: DynamoKeys.healthProfile(elderId) })
    );
  }

  async getVolunteer(volunteerId: string): Promise<VolunteerProfile | null> {
    const res = await this.ddb.send(
      new GetCommand({ TableName: this.tableName, Key: DynamoKeys.volunteerProfile(volunteerId) })
    );
    return (res.Item as VolunteerProfile | undefined) ?? null;
  }

  async putVolunteer(volunteer: VolunteerProfile): Promise<void> {
    const geoKeys = volunteer.geohash5
      ? DynamoKeys.volunteerGeoGsi1(
          volunteer.countryCode,
          volunteer.geohash5,
          volunteer.isOnline,
          volunteer.volunteerId
        )
      : {};
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.volunteerProfile(volunteer.volunteerId),
          ...volunteer,
          ...geoKeys,
          GSI2PK: `VOL_STATUS#${volunteer.verificationStatus}`,
          GSI2SK: `UPDATED#${volunteer.updatedAt}`,
        },
      })
    );
  }

  async updateVolunteerLocationAndOnline(
    volunteerId: string,
    isOnline: boolean,
    location?: GeoPoint,
    geohash5?: string
  ): Promise<VolunteerProfile> {
    const existing = await this.getVolunteer(volunteerId);
    if (!existing) {
      throw new AppError(404, 'VOLUNTEER_NOT_FOUND', 'Volunteer profile not found');
    }
    const updated: VolunteerProfile = {
      ...existing,
      isOnline,
      currentLocation: location ?? existing.currentLocation,
      geohash5: geohash5 ?? existing.geohash5,
      updatedAt: new Date().toISOString(),
    };
    await this.putVolunteer(updated);
    return updated;
  }

  async updateVolunteerVerification(
    volunteerId: string,
    status: VolunteerVerificationStatus
  ): Promise<VolunteerProfile> {
    const existing = await this.getVolunteer(volunteerId);
    if (!existing) {
      throw new AppError(404, 'VOLUNTEER_NOT_FOUND', 'Volunteer profile not found');
    }
    const updated: VolunteerProfile = {
      ...existing,
      verificationStatus: status,
      verifiedBadge: status === 'VERIFIED',
      updatedAt: new Date().toISOString(),
    };
    await this.putVolunteer(updated);
    return updated;
  }

  async queryOnlineVolunteersInGeohashes(
    countryCode: string,
    geohashes: string[]
  ): Promise<VolunteerProfile[]> {
    const results = await Promise.all(
      geohashes.map((gh) =>
        this.ddb.send(
          new QueryCommand({
            TableName: this.tableName,
            IndexName: 'GSI1',
            KeyConditionExpression: 'GSI1PK = :pk AND begins_with(GSI1SK, :skPrefix)',
            FilterExpression: 'verificationStatus = :verified',
            ExpressionAttributeValues: {
              ':pk': `VOL_GEO#${countryCode.toUpperCase()}#${gh}`,
              ':skPrefix': 'ONLINE#1#',
              ':verified': 'VERIFIED',
            },
          })
        )
      )
    );
    return results.flatMap((r) => (r.Items ?? []) as VolunteerProfile[]);
  }

  async listVolunteersByStatus(status: VolunteerVerificationStatus): Promise<VolunteerProfile[]> {
    const res = await this.ddb.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI2',
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: { ':pk': `VOL_STATUS#${status}` },
      })
    );
    return (res.Items ?? []) as VolunteerProfile[];
  }

  async putBooking(booking: Booking): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.bookingMeta(booking.bookingId),
          ...booking,
          GSI1PK: `ZONE#${booking.zoneId}#STATUS#${booking.status}`,
          GSI1SK: `CREATED#${booking.createdAt}`,
          GSI2PK: `CLIENT#${booking.clientUserId}`,
          GSI2SK: `BOOKING#${booking.createdAt}#${booking.bookingId}`,
          GSI3PK: `COUNTRY#${booking.countryCode}#STATUS#${booking.status}`,
          GSI3SK: `CREATED#${booking.createdAt}`,
        },
      })
    );
  }

  async getBooking(bookingId: string): Promise<Booking | null> {
    const res = await this.ddb.send(
      new GetCommand({ TableName: this.tableName, Key: DynamoKeys.bookingMeta(bookingId) })
    );
    return (res.Item as Booking | undefined) ?? null;
  }

  async atomicAcceptBooking(params: {
    bookingId: string;
    volunteer: VolunteerProfile;
    nowIso: string;
  }): Promise<Booking> {
    const current = await this.getBooking(params.bookingId);
    if (!current) {
      throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found');
    }

    const timelineEntry = {
      status: 'ACCEPTED' as const,
      timestamp: params.nowIso,
      actorId: params.volunteer.volunteerId,
      actorRole: 'volunteer' as const,
      note: `${params.volunteer.fullName} accepted the request`,
    };

    try {
      const res = await this.ddb.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: DynamoKeys.bookingMeta(params.bookingId),
          ConditionExpression: '#status = :searching AND attribute_not_exists(assignedVolunteerId)',
          UpdateExpression:
            'SET #status = :accepted, assignedVolunteerId = :vid, assignedVolunteerName = :vname, ' +
            'assignedVolunteerRating = :vrating, assignedVolunteerVerified = :vverified, ' +
            'GSI1PK = :gsi1pk, GSI3PK = :gsi3pk, updatedAt = :now, ' +
            'version = version + :one, timeline = list_append(timeline, :tl)',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':searching': 'SEARCHING',
            ':accepted': 'ACCEPTED',
            ':vid': params.volunteer.volunteerId,
            ':vname': params.volunteer.fullName,
            ':vrating': params.volunteer.ratingAverage,
            ':vverified': params.volunteer.verifiedBadge,
            ':gsi1pk': `ZONE#${current.zoneId}#STATUS#ACCEPTED`,
            ':gsi3pk': `COUNTRY#${current.countryCode}#STATUS#ACCEPTED`,
            ':now': params.nowIso,
            ':one': 1,
            ':tl': [timelineEntry],
          },
          ReturnValues: 'ALL_NEW',
        })
      );
      return res.Attributes as Booking;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new AppError(
          409,
          'ALREADY_TAKEN',
          'This request was already accepted by another volunteer'
        );
      }
      throw err;
    }
  }

  async updateBooking(booking: Booking): Promise<void> {
    await this.putBooking(booking);
  }

  async listBookingsForClient(clientUserId: string): Promise<Booking[]> {
    const res = await this.ddb.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI2',
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: { ':pk': `CLIENT#${clientUserId}` },
        ScanIndexForward: false,
      })
    );
    return (res.Items ?? []) as Booking[];
  }

  async listBookingsForVolunteer(volunteerId: string): Promise<Booking[]> {
    const res = await this.ddb.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI3',
        KeyConditionExpression: 'GSI3PK = :pk',
        FilterExpression: 'assignedVolunteerId = :vid',
        ExpressionAttributeValues: {
          ':pk': 'COUNTRY#IN#STATUS#COMPLETED',
          ':vid': volunteerId,
        },
        ScanIndexForward: false,
      })
    );
    return (res.Items ?? []) as Booking[];
  }

  async listBookingsByStatus(countryCode: string, status: BookingStatus): Promise<Booking[]> {
    const res = await this.ddb.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI3',
        KeyConditionExpression: 'GSI3PK = :pk',
        ExpressionAttributeValues: { ':pk': `COUNTRY#${countryCode.toUpperCase()}#STATUS#${status}` },
        ScanIndexForward: false,
      })
    );
    return (res.Items ?? []) as Booking[];
  }

  async listDueScheduledBookings(nowIso: string): Promise<Booking[]> {
    const searching = await this.listBookingsByStatus('IN', 'SEARCHING');
    return searching.filter((b) => b.isScheduled && b.scheduledFor <= nowIso);
  }

  async appendChatMessage(msg: ChatMessageRecord): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.bookingChat(msg.bookingId, msg.timestamp, msg.msgId),
          ...msg,
        },
      })
    );
  }

  async listChatMessages(bookingId: string): Promise<ChatMessageRecord[]> {
    const res = await this.ddb.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: { ':pk': `BOOKING#${bookingId}`, ':prefix': 'CHAT#' },
      })
    );
    return (res.Items ?? []) as ChatMessageRecord[];
  }

  async putRating(rating: RatingRecord): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.bookingRating(rating.bookingId),
          ...rating,
          GSI1PK: `VOL_RATING#${rating.volunteerId}`,
          GSI1SK: `${rating.createdAt}#${rating.bookingId}`,
        },
      })
    );
  }

  async putReport(report: ReportDispute): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.reportDispute(report.reportId),
          ...report,
          GSI1PK: `BOOKING#${report.bookingId}`,
          GSI1SK: `REPORT#${report.reportId}`,
          GSI3PK: `REPORT_STATUS#${report.status}`,
          GSI3SK: report.createdAt,
        },
      })
    );
  }

  async listReports(): Promise<ReportDispute[]> {
    const res = await this.ddb.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI3',
        KeyConditionExpression: 'GSI3PK = :pk',
        ExpressionAttributeValues: { ':pk': 'REPORT_STATUS#OPEN' },
        ScanIndexForward: false,
      })
    );
    return (res.Items ?? []) as ReportDispute[];
  }

  async updateReportStatus(
    reportId: string,
    status: ReportDispute['status'],
    adminNotes?: string
  ): Promise<ReportDispute> {
    const res = await this.ddb.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: DynamoKeys.reportDispute(reportId),
        UpdateExpression:
          'SET #status = :status, GSI3PK = :gsi3pk, adminNotes = :notes, updatedAt = :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':status': status,
          ':gsi3pk': `REPORT_STATUS#${status}`,
          ':notes': adminNotes ?? '',
          ':now': new Date().toISOString(),
        },
        ReturnValues: 'ALL_NEW',
      })
    );
    return res.Attributes as ReportDispute;
  }

  async putPayment(payment: PaymentRecord): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.bookingPayment(payment.bookingId, payment.paymentId),
          ...payment,
          GSI1PK: `PAY_STATUS#${payment.status}`,
          GSI1SK: payment.createdAt,
          GSI3PK: payment.volunteerId ? `VOL_EARN#${payment.volunteerId}` : undefined,
          GSI3SK: payment.volunteerId ? payment.createdAt : undefined,
        },
      })
    );
  }

  async listPaymentsForVolunteer(volunteerId: string): Promise<PaymentRecord[]> {
    const res = await this.ddb.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI3',
        KeyConditionExpression: 'GSI3PK = :pk',
        ExpressionAttributeValues: { ':pk': `VOL_EARN#${volunteerId}` },
        ScanIndexForward: false,
      })
    );
    return (res.Items ?? []) as PaymentRecord[];
  }

  async getZoneConfig(countryCode: string, zoneId: string): Promise<ZonePricingConfig> {
    const res = await this.ddb.send(
      new GetCommand({
        TableName: this.tableName,
        Key: DynamoKeys.zoneConfig(countryCode, zoneId),
      })
    );
    return (res.Item as ZonePricingConfig | undefined) ?? DEFAULT_BIHAR_ZONE_CONFIG;
  }

  async putZoneConfig(config: ZonePricingConfig): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.zoneConfig(config.countryCode, config.zoneId),
          ...config,
          GSI1PK: 'CONFIG#ALL',
          GSI1SK: `${config.countryCode.toUpperCase()}#${config.zoneId}`,
        },
      })
    );
  }

  async appendAuditLog(entry: AuditLogEntry): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.auditLog(entry.timestamp, entry.auditId),
          ...entry,
          GSI1PK: `AUDIT_ACTOR#${entry.actorId}`,
          GSI1SK: entry.timestamp,
          GSI2PK: `AUDIT_TARGET#${entry.targetId}`,
          GSI2SK: entry.timestamp,
        },
      })
    );
  }

  async listAuditLogs(yearMonth: string): Promise<AuditLogEntry[]> {
    const res = await this.ddb.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': `AUDIT#${yearMonth}` },
        ScanIndexForward: false,
        Limit: 100,
      })
    );
    return (res.Items ?? []) as AuditLogEntry[];
  }

  async putWsConnection(conn: WsConnectionRecord): Promise<void> {
    await this.ddb.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...DynamoKeys.wsConnection(conn.connectionId),
          ...conn,
          GSI1PK: `WS_USER#${conn.userId}`,
          GSI1SK: `WS#${conn.connectionId}`,
        },
      })
    );
  }

  async deleteWsConnection(connectionId: string): Promise<void> {
    await this.ddb.send(
      new DeleteCommand({
        TableName: this.tableName,
        Key: DynamoKeys.wsConnection(connectionId),
      })
    );
  }

  async getWsConnectionsForUsers(userIds: string[]): Promise<string[]> {
    const results = await Promise.all(
      userIds.map((uid) =>
        this.ddb.send(
          new QueryCommand({
            TableName: this.tableName,
            IndexName: 'GSI1',
            KeyConditionExpression: 'GSI1PK = :pk',
            ExpressionAttributeValues: { ':pk': `WS_USER#${uid}` },
          })
        )
      )
    );
    return results.flatMap((r) => (r.Items ?? []).map((i) => i.connectionId as string));
  }

  async exportUserData(userId: string): Promise<Record<string, unknown>> {
    const [user, bookings, volunteerProfile] = await Promise.all([
      this.getUser(userId),
      this.listBookingsForClient(userId),
      this.getVolunteer(userId),
    ]);
    return {
      exportedAt: new Date().toISOString(),
      user,
      bookings,
      volunteerProfile,
    };
  }

  async deleteUserData(userId: string): Promise<void> {
    await this.ddb.send(
      new DeleteCommand({ TableName: this.tableName, Key: DynamoKeys.userProfile(userId) })
    );
  }
}
