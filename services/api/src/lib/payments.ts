import crypto from 'node:crypto';
import type { CurrencyCode, PaymentProviderName, PaymentStatus } from '@apno-saath/core';
import { AppError, generateId } from './crypto.js';
import { getSecretJson } from './secrets.js';

export interface CreatePaymentOrderInput {
  bookingId: string;
  amountMinor: number;
  currency: CurrencyCode;
  clientUserId: string;
}

export interface PaymentOrderResult {
  paymentId: string;
  provider: PaymentProviderName;
  providerOrderId: string;
  amountMinor: number;
  currency: CurrencyCode;
  status: PaymentStatus;
  clientPayload: Record<string, string | number>;
}

export interface PaymentGateway {
  readonly provider: PaymentProviderName;
  createOrder(input: CreatePaymentOrderInput): Promise<PaymentOrderResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string): Promise<boolean>;
}

export class RazorpayGateway implements PaymentGateway {
  readonly provider = 'razorpay' as const;

  async createOrder(input: CreatePaymentOrderInput): Promise<PaymentOrderResult> {
    if (input.currency !== 'INR') {
      throw new AppError(400, 'UNSUPPORTED_CURRENCY', 'Razorpay India adapter supports INR');
    }
    const secret = await getSecretJson('RAZORPAY_SECRET_ARN');
    const keyId = secret.keyId ?? process.env.RAZORPAY_KEY_ID;
    const keySecret = secret.keySecret ?? process.env.RAZORPAY_KEY_SECRET;

    const paymentId = generateId('pay');

    if (keyId && keySecret) {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: input.amountMinor,
          currency: 'INR',
          receipt: input.bookingId,
          notes: { bookingId: input.bookingId, clientUserId: input.clientUserId },
        }),
      });
      if (!res.ok) {
        throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Failed to create Razorpay order');
      }
      const order = (await res.json()) as { id: string };
      return {
        paymentId,
        provider: 'razorpay',
        providerOrderId: order.id,
        amountMinor: input.amountMinor,
        currency: 'INR',
        status: 'PENDING',
        clientPayload: { keyId, orderId: order.id, amountMinor: input.amountMinor, currency: 'INR' },
      };
    }

    // Sandbox order when live Razorpay secret is not configured
    const sandboxOrderId = `order_sandbox_${paymentId}`;
    return {
      paymentId,
      provider: 'razorpay',
      providerOrderId: sandboxOrderId,
      amountMinor: input.amountMinor,
      currency: 'INR',
      status: 'PENDING',
      clientPayload: {
        keyId: 'rzp_test_sandbox',
        orderId: sandboxOrderId,
        amountMinor: input.amountMinor,
        currency: 'INR',
      },
    };
  }

  async verifyWebhookSignature(rawBody: string, signatureHeader: string): Promise<boolean> {
    const secret = await getSecretJson('RAZORPAY_SECRET_ARN');
    const webhookSecret = secret.webhookSecret ?? process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret || !signatureHeader) return false;

    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

export class StripeGateway implements PaymentGateway {
  readonly provider = 'stripe' as const;

  async createOrder(input: CreatePaymentOrderInput): Promise<PaymentOrderResult> {
    const secret = await getSecretJson('STRIPE_SECRET_ARN');
    const secretKey = secret.secretKey ?? process.env.STRIPE_SECRET_KEY;
    const paymentId = generateId('pay');

    if (secretKey) {
      const form = new URLSearchParams({
        amount: String(input.amountMinor),
        currency: input.currency.toLowerCase(),
        'metadata[bookingId]': input.bookingId,
        'automatic_payment_methods[enabled]': 'true',
      });
      const res = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      if (!res.ok) {
        throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'Failed to create Stripe PaymentIntent');
      }
      const pi = (await res.json()) as { id: string; client_secret: string };
      return {
        paymentId,
        provider: 'stripe',
        providerOrderId: pi.id,
        amountMinor: input.amountMinor,
        currency: input.currency,
        status: 'PENDING',
        clientPayload: { paymentIntentId: pi.id, clientSecret: pi.client_secret },
      };
    }

    const sandboxPi = `pi_sandbox_${paymentId}`;
    return {
      paymentId,
      provider: 'stripe',
      providerOrderId: sandboxPi,
      amountMinor: input.amountMinor,
      currency: input.currency,
      status: 'PENDING',
      clientPayload: { paymentIntentId: sandboxPi, clientSecret: `${sandboxPi}_secret_sandbox` },
    };
  }

  async verifyWebhookSignature(rawBody: string, signatureHeader: string): Promise<boolean> {
    const secret = await getSecretJson('STRIPE_SECRET_ARN');
    const webhookSecret = secret.webhookSecret ?? process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret || !signatureHeader) return false;

    const parts = Object.fromEntries(
      signatureHeader.split(',').map((kv) => {
        const [k, v] = kv.split('=');
        return [k?.trim() ?? '', v?.trim() ?? ''];
      })
    );
    if (!parts.t || !parts.v1) return false;
    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${parts.t}.${rawBody}`)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(parts.v1, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

export class CashGateway implements PaymentGateway {
  readonly provider = 'cash' as const;

  async createOrder(input: CreatePaymentOrderInput): Promise<PaymentOrderResult> {
    const paymentId = generateId('cash');
    return {
      paymentId,
      provider: 'cash',
      providerOrderId: paymentId,
      amountMinor: input.amountMinor,
      currency: input.currency,
      status: 'CASH_RECORDED',
      clientPayload: { mode: 'cash_to_volunteer', amountMinor: input.amountMinor },
    };
  }

  async verifyWebhookSignature(): Promise<boolean> {
    return true;
  }
}

export function selectPaymentGateway(countryCode: string, method: 'UPI' | 'CARD' | 'CASH'): PaymentGateway {
  if (method === 'CASH') return new CashGateway();
  if (countryCode.toUpperCase() === 'IN' || method === 'UPI') return new RazorpayGateway();
  return new StripeGateway();
}
