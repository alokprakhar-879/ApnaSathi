import crypto from 'node:crypto';
import type {
  CreateAuthChallengeTriggerEvent,
  DefineAuthChallengeTriggerEvent,
  VerifyAuthChallengeResponseTriggerEvent,
} from 'aws-lambda';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';

const sns = new SNSClient({ region: process.env.AWS_REGION ?? 'ap-south-1' });

/**
 * Passwordless SMS OTP Cognito Custom Auth Challenge triggers.
 * Used as an optional fallback for volunteers or elders without Google Sign-In.
 */
export async function defineAuthChallenge(
  event: DefineAuthChallengeTriggerEvent
): Promise<DefineAuthChallengeTriggerEvent> {
  const session = event.request.session;
  if (session.length === 0) {
    event.response.challengeName = 'CUSTOM_CHALLENGE';
    event.response.issueTokens = false;
    event.response.failAuthentication = false;
  } else if (session.at(-1)?.challengeResult === true) {
    event.response.issueTokens = true;
    event.response.failAuthentication = false;
  } else if (session.length >= 3) {
    event.response.issueTokens = false;
    event.response.failAuthentication = true;
  } else {
    event.response.challengeName = 'CUSTOM_CHALLENGE';
    event.response.issueTokens = false;
    event.response.failAuthentication = false;
  }
  return event;
}

export async function createAuthChallenge(
  event: CreateAuthChallengeTriggerEvent
): Promise<CreateAuthChallengeTriggerEvent> {
  const otp = String(crypto.randomInt(100000, 1000000));
  const phone = event.request.userAttributes.phone_number;

  if (phone && process.env.ENABLE_SMS === 'true') {
    await sns.send(
      new PublishCommand({
        PhoneNumber: phone,
        Message: `Apno Saath login OTP: ${otp}. Never share this with anyone.`,
        MessageAttributes: {
          'AWS.SNS.SMS.SMSType': { DataType: 'String', StringValue: 'Transactional' },
        },
      })
    );
  }

  event.response.publicChallengeParameters = { channel: 'SMS' };
  event.response.privateChallengeParameters = { answer: otp };
  event.response.challengeMetadata = 'SMS_OTP_CHALLENGE';
  return event;
}

export async function verifyAuthChallengeResponse(
  event: VerifyAuthChallengeResponseTriggerEvent
): Promise<VerifyAuthChallengeResponseTriggerEvent> {
  const expected = event.request.privateChallengeParameters.answer ?? '';
  const provided = event.request.challengeAnswer ?? '';
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  event.response.answerCorrect =
    a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  return event;
}
