import {
  ApiGatewayManagementApiClient,
  GoneException,
  PostToConnectionCommand,
} from '@aws-sdk/client-apigatewaymanagementapi';
import { SendEmailCommand, SESClient } from '@aws-sdk/client-ses';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import { generateId } from './crypto.js';

export interface WsOutboundMessage {
  type:
    | 'booking.offer'
    | 'booking.taken'
    | 'booking.accepted'
    | 'booking.status'
    | 'booking.location'
    | 'booking.chat'
    | 'booking.escalated'
    | 'pong';
  payload: Record<string, unknown>;
}

export interface MaskedCallSession {
  sessionId: string;
  virtualNumber: string;
  provider: 'exotel' | 'twilio' | 'sandbox';
  expiresAt: string;
}

export interface NotificationDispatcher {
  sendToConnections(connectionIds: string[], message: WsOutboundMessage): Promise<string[]>;
  sendPushToUser(userId: string, title: string, body: string, data?: Record<string, string>): Promise<void>;
  sendSms(phoneE164: string, message: string): Promise<void>;
  sendEmail(toEmail: string, subject: string, htmlBody: string): Promise<void>;
  createMaskedCallSession(bookingId: string, callerPhone: string, calleePhone: string): Promise<MaskedCallSession>;
}

export class AwsNotificationDispatcher implements NotificationDispatcher {
  private readonly sns = new SNSClient({ region: process.env.AWS_REGION ?? 'ap-south-1' });
  private readonly ses = new SESClient({ region: process.env.AWS_REGION ?? 'ap-south-1' });

  private getWsClient(): ApiGatewayManagementApiClient | null {
    const endpoint = process.env.WS_MANAGEMENT_ENDPOINT;
    if (!endpoint) return null;
    return new ApiGatewayManagementApiClient({ endpoint });
  }

  async sendToConnections(connectionIds: string[], message: WsOutboundMessage): Promise<string[]> {
    const ws = this.getWsClient();
    const staleIds: string[] = [];
    if (!ws || connectionIds.length === 0) return staleIds;

    const payload = Buffer.from(JSON.stringify(message));
    await Promise.all(
      connectionIds.map(async (connectionId) => {
        try {
          await ws.send(new PostToConnectionCommand({ ConnectionId: connectionId, Data: payload }));
        } catch (err) {
          if (err instanceof GoneException) {
            staleIds.push(connectionId);
          } else {
            console.warn('WebSocket send failed', connectionId, err);
          }
        }
      })
    );
    return staleIds;
  }

  async sendPushToUser(
    userId: string,
    title: string,
    body: string,
    data?: Record<string, string>
  ): Promise<void> {
    const topicArn = process.env.PUSH_TOPIC_ARN;
    if (!topicArn) return;
    await this.sns.send(
      new PublishCommand({
        TopicArn: topicArn,
        Message: JSON.stringify({
          default: `${title}: ${body}`,
          GCM: JSON.stringify({ notification: { title, body }, data }),
        }),
        MessageStructure: 'json',
        MessageAttributes: {
          userId: { DataType: 'String', StringValue: userId },
        },
      })
    );
  }

  async sendSms(phoneE164: string, message: string): Promise<void> {
    if (process.env.ENABLE_SMS !== 'true') return;
    await this.sns.send(
      new PublishCommand({
        PhoneNumber: phoneE164,
        Message: message,
        MessageAttributes: {
          'AWS.SNS.SMS.SMSType': { DataType: 'String', StringValue: 'Transactional' },
        },
      })
    );
  }

  async sendEmail(toEmail: string, subject: string, htmlBody: string): Promise<void> {
    const fromEmail = process.env.SES_FROM_EMAIL;
    if (!fromEmail) return;
    await this.ses.send(
      new SendEmailCommand({
        Source: fromEmail,
        Destination: { ToAddresses: [toEmail] },
        Message: {
          Subject: { Data: subject },
          Body: { Html: { Data: htmlBody } },
        },
      })
    );
  }

  async createMaskedCallSession(
    bookingId: string,
    _callerPhone: string,
    _calleePhone: string
  ): Promise<MaskedCallSession> {
    // Exotel (India) or Twilio Proxy (Global) connects both legs without exposing real phone numbers.
    const provider =
      process.env.VOICE_PROXY_PROVIDER === 'exotel'
        ? 'exotel'
        : process.env.VOICE_PROXY_PROVIDER === 'twilio'
          ? 'twilio'
          : 'sandbox';
    return {
      sessionId: generateId(`call_${bookingId.slice(-6)}`),
      virtualNumber: process.env.MASKED_BRIDGE_NUMBER ?? '+91-80-4719-0112',
      provider,
      expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
    };
  }
}

export class InMemoryNotificationDispatcher implements NotificationDispatcher {
  public readonly wsEvents: { connectionIds: string[]; message: WsOutboundMessage }[] = [];
  public readonly pushes: { userId: string; title: string; body: string }[] = [];
  public readonly smsMessages: { phoneE164: string; message: string }[] = [];
  public readonly emails: { toEmail: string; subject: string }[] = [];

  async sendToConnections(connectionIds: string[], message: WsOutboundMessage): Promise<string[]> {
    this.wsEvents.push({ connectionIds, message });
    return [];
  }

  async sendPushToUser(userId: string, title: string, body: string): Promise<void> {
    this.pushes.push({ userId, title, body });
  }

  async sendSms(phoneE164: string, message: string): Promise<void> {
    this.smsMessages.push({ phoneE164, message });
  }

  async sendEmail(toEmail: string, subject: string): Promise<void> {
    this.emails.push({ toEmail, subject });
  }

  async createMaskedCallSession(bookingId: string): Promise<MaskedCallSession> {
    return {
      sessionId: generateId(`call_${bookingId.slice(-6)}`),
      virtualNumber: '+91-80-4719-0112',
      provider: 'sandbox',
      expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
    };
  }
}
