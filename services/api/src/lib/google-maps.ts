import { haversineDistanceKm, type GeoPoint } from '@apno-saath/core';
import { getSecretJson } from './secrets.js';

export interface RouteEtaResult {
  volunteerId: string;
  distanceKm: number;
  etaMinutes: number;
  source: 'google_routes' | 'haversine_fallback';
}

export interface PlaceSuggestion {
  placeId: string;
  description: string;
}

export interface GoogleMapsClient {
  autocompletePlaces(
    query: string,
    countryCode: string,
    sessionToken?: string
  ): Promise<PlaceSuggestion[]>;
  geocodeAddress(address: string, countryCode: string): Promise<GeoPoint | null>;
  computeShortlistEtas(
    pickup: GeoPoint,
    candidates: { volunteerId: string; location: GeoPoint }[]
  ): Promise<Map<string, RouteEtaResult>>;
}

const MAX_ROUTES_MATRIX_DESTINATIONS = 25;

export class ProductionGoogleMapsClient implements GoogleMapsClient {
  private async getApiKey(): Promise<string | undefined> {
    if (process.env.GOOGLE_MAPS_SERVER_KEY) {
      return process.env.GOOGLE_MAPS_SERVER_KEY;
    }
    const secret = await getSecretJson('GOOGLE_MAPS_SECRET_ARN');
    return secret.apiKey;
  }

  async autocompletePlaces(
    query: string,
    countryCode: string,
    sessionToken?: string
  ): Promise<PlaceSuggestion[]> {
    const apiKey = await this.getApiKey();
    if (!apiKey) {
      return [];
    }

    const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
      },
      body: JSON.stringify({
        input: query,
        includedRegionCodes: [countryCode.toLowerCase()],
        sessionToken,
      }),
    });

    if (!res.ok) {
      console.warn('Places API autocomplete non-200', res.status);
      return [];
    }

    const data = (await res.json()) as {
      suggestions?: { placePrediction?: { placeId?: string; text?: { text?: string } } }[];
    };

    return (data.suggestions ?? [])
      .map((s) => s.placePrediction)
      .filter((p): p is { placeId: string; text: { text: string } } =>
        Boolean(p?.placeId && p?.text?.text)
      )
      .map((p) => ({ placeId: p.placeId, description: p.text.text }));
  }

  async geocodeAddress(address: string, countryCode: string): Promise<GeoPoint | null> {
    const apiKey = await this.getApiKey();
    if (!apiKey) {
      return null;
    }

    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('address', address);
    url.searchParams.set('components', `country:${countryCode}`);
    url.searchParams.set('key', apiKey);

    const res = await fetch(url.toString());
    if (!res.ok) return null;

    const data = (await res.json()) as {
      results?: { geometry?: { location?: { lat: number; lng: number } } }[];
    };
    const loc = data.results?.[0]?.geometry?.location;
    return loc ? { lat: loc.lat, lng: loc.lng } : null;
  }

  /**
   * Calls Google Routes API computeRouteMatrix ONLY on pre-shortlisted candidates
   * (max 25) to keep Maps spend predictable and stay within quota.
   */
  async computeShortlistEtas(
    pickup: GeoPoint,
    candidates: { volunteerId: string; location: GeoPoint }[]
  ): Promise<Map<string, RouteEtaResult>> {
    const out = new Map<string, RouteEtaResult>();
    const shortlisted = candidates.slice(0, MAX_ROUTES_MATRIX_DESTINATIONS);
    if (shortlisted.length === 0) return out;

    const fallback = () => {
      for (const c of shortlisted) {
        const dist = haversineDistanceKm(c.location, pickup);
        const etaMinutes = Math.max(3, Math.ceil((dist / 22) * 60));
        out.set(c.volunteerId, {
          volunteerId: c.volunteerId,
          distanceKm: Number(dist.toFixed(2)),
          etaMinutes,
          source: 'haversine_fallback',
        });
      }
      return out;
    };

    const apiKey = await this.getApiKey();
    if (!apiKey) {
      return fallback();
    }

    try {
      const res = await fetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,distanceMeters,condition',
        },
        body: JSON.stringify({
          origins: shortlisted.map((c) => ({
            waypoint: { location: { latLng: { latitude: c.location.lat, longitude: c.location.lng } } },
          })),
          destinations: [
            { waypoint: { location: { latLng: { latitude: pickup.lat, longitude: pickup.lng } } } },
          ],
          travelMode: 'TWO_WHEELER',
          routingPreference: 'TRAFFIC_AWARE',
        }),
      });

      if (!res.ok) {
        console.warn('Routes API failed, using Haversine fallback', res.status);
        return fallback();
      }

      const matrix = (await res.json()) as {
        originIndex?: number;
        distanceMeters?: number;
        duration?: string;
      }[];

      for (const entry of matrix) {
        const idx = entry.originIndex ?? -1;
        const candidate = shortlisted[idx];
        if (!candidate) continue;
        const meters = entry.distanceMeters ?? 0;
        const seconds = Number((entry.duration ?? '0s').replace('s', '')) || 180;
        out.set(candidate.volunteerId, {
          volunteerId: candidate.volunteerId,
          distanceKm: Number((meters / 1000).toFixed(2)),
          etaMinutes: Math.max(2, Math.ceil(seconds / 60)),
          source: 'google_routes',
        });
      }
      return out.size > 0 ? out : fallback();
    } catch (err) {
      console.warn('Routes API error, using Haversine fallback', err);
      return fallback();
    }
  }
}
