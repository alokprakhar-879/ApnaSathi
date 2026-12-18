import crypto from 'node:crypto';

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function generateArrivalOtp(): string {
  return String(crypto.randomInt(1000, 10000));
}

export function hashOtp(otp: string, bookingId: string, pepper: string): string {
  return crypto
    .createHmac('sha256', pepper)
    .update(`${bookingId}:${otp}`)
    .digest('hex');
}

export function verifyOtpHash(
  otp: string,
  bookingId: string,
  expectedHash: string,
  pepper: string
): boolean {
  const candidate = hashOtp(otp, bookingId, pepper);
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashGovId(govIdType: string, last4OrNumber: string, referralPhone: string): string {
  return crypto
    .createHash('sha256')
    .update(`${govIdType}:${last4OrNumber.toUpperCase()}:${referralPhone}`)
    .digest('hex');
}
