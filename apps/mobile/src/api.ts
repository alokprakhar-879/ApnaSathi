import type { Booking, ServiceType, ZonePricingConfig } from '@apno-saath/core';

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://api-dev.apnosaath.example.com';

export class ApnoSaathMobileClient {
  constructor(private readonly getJwt: () => string | null) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = this.getJwt();
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: res.statusText }));
      throw new Error(err.message ?? `Request failed (${res.status})`);
    }
    return (await res.json()) as T;
  }

  getZoneConfig(countryCode = 'IN', zoneId = 'IN-BIHAR-BEGUSARAI') {
    return this.request<ZonePricingConfig>(
      `/v1/config/zone?country=${countryCode}&zoneId=${zoneId}`
    );
  }

  createBooking(payload: {
    bookingMode: 'self' | 'family';
    elderName: string;
    serviceType: ServiceType;
    estimatedDurationMinutes: number;
    pickup: { lat: number; lng: number; addressLine: string };
    paymentMethod: 'UPI' | 'CARD' | 'CASH';
  }) {
    return this.request<{ booking: Booking }>('/v1/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  acceptBooking(bookingId: string) {
    return this.request<{ booking: Booking }>(`/v1/bookings/${bookingId}/accept`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  updateVolunteerAvailability(isOnline: boolean, lat?: number, lng?: number) {
    return this.request('/v1/volunteers/availability', {
      method: 'PUT',
      body: JSON.stringify({ isOnline, lat, lng }),
    });
  }
}
