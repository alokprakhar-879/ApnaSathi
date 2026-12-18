import type { GeoPoint } from '../domain/types.js';

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

const NEIGHBOR_DIRECTIONS: Record<'N' | 'S' | 'E' | 'W', { even: string; odd: string }> = {
  N: { even: 'p0r21436x8zb9dcf5h7kjnmqesgutwvy', odd: 'bc01fg45238967deuvhjyznpkmstqrwx' },
  S: { even: '14365h7k9dcfesgujnmqp0r2twvyx8zb', odd: '238967debc01fg45kmstqrwxuvhjyznp' },
  E: { even: 'bc01fg45238967deuvhjyznpkmstqrwx', odd: 'p0r21436x8zb9dcf5h7kjnmqesgutwvy' },
  W: { even: '238967debc01fg45kmstqrwxuvhjyznp', odd: '14365h7k9dcfesgujnmqp0r2twvyx8zb' },
};

const BORDER_CHARS: Record<'N' | 'S' | 'E' | 'W', { even: string; odd: string }> = {
  N: { even: 'prxz', odd: 'bcfguvyz' },
  S: { even: '028b', odd: '0145hjnp' },
  E: { even: 'bcfguvyz', odd: 'prxz' },
  W: { even: '0145hjnp', odd: '028b' },
};

export function encodeGeohash(lat: number, lng: number, precision = 5): string {
  if (lat < -90 || lat > 90) throw new RangeError(`Invalid latitude: ${lat}`);
  if (lng < -180 || lng > 180) throw new RangeError(`Invalid longitude: ${lng}`);
  if (precision < 1 || precision > 12) throw new RangeError(`Invalid precision: ${precision}`);

  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  let isEven = true;
  let bit = 0;
  let ch = 0;
  let hash = '';

  while (hash.length < precision) {
    if (isEven) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) {
        ch |= 1 << (4 - bit);
        lngMin = mid;
      } else {
        lngMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        ch |= 1 << (4 - bit);
        latMin = mid;
      } else {
        latMax = mid;
      }
    }

    isEven = !isEven;
    if (bit < 4) {
      bit++;
    } else {
      hash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }

  return hash;
}

export function decodeGeohashBounds(geohash: string): {
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
  center: GeoPoint;
} {
  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  let isEven = true;

  for (const char of geohash.toLowerCase()) {
    const idx = BASE32.indexOf(char);
    if (idx === -1) throw new Error(`Invalid geohash char: ${char}`);

    for (let n = 4; n >= 0; n--) {
      const bitN = (idx >> n) & 1;
      if (isEven) {
        const mid = (lngMin + lngMax) / 2;
        if (bitN === 1) lngMin = mid;
        else lngMax = mid;
      } else {
        const mid = (latMin + latMax) / 2;
        if (bitN === 1) latMin = mid;
        else latMax = mid;
      }
      isEven = !isEven;
    }
  }

  return {
    latMin,
    latMax,
    lngMin,
    lngMax,
    center: {
      lat: (latMin + latMax) / 2,
      lng: (lngMin + lngMax) / 2,
    },
  };
}

export function adjacentGeohash(geohash: string, direction: 'N' | 'S' | 'E' | 'W'): string {
  const normalized = geohash.toLowerCase();
  const lastChar = normalized.slice(-1);
  const type = normalized.length % 2 === 0 ? 'even' : 'odd';
  let parent = normalized.slice(0, -1);

  if (BORDER_CHARS[direction][type].includes(lastChar) && parent.length > 0) {
    parent = adjacentGeohash(parent, direction);
  }

  const idx = NEIGHBOR_DIRECTIONS[direction][type].indexOf(lastChar);
  if (idx === -1) throw new Error(`Invalid geohash character: ${lastChar}`);
  return `${parent}${BASE32[idx]}`;
}

export function getGeohashNeighborhood(geohash: string): string[] {
  const n = adjacentGeohash(geohash, 'N');
  const s = adjacentGeohash(geohash, 'S');
  const e = adjacentGeohash(geohash, 'E');
  const w = adjacentGeohash(geohash, 'W');
  const ne = adjacentGeohash(n, 'E');
  const nw = adjacentGeohash(n, 'W');
  const se = adjacentGeohash(s, 'E');
  const sw = adjacentGeohash(s, 'W');
  return Array.from(new Set([geohash, n, ne, e, se, s, sw, w, nw]));
}

/**
 * Returns precision-5 geohash cells (~4.9km x 4.9km) covering the search radius.
 * For > 5km we also expand the 2-ring neighborhood so 8km waves never miss edge volunteers.
 */
export function getSearchGeohashCells(center: GeoPoint, radiusKm: number): string[] {
  const centerHash = encodeGeohash(center.lat, center.lng, 5);
  const ring1 = getGeohashNeighborhood(centerHash);
  if (radiusKm <= 5) {
    return ring1;
  }
  const expanded = new Set<string>(ring1);
  for (const cell of ring1) {
    for (const neighbor of getGeohashNeighborhood(cell)) {
      expanded.add(neighbor);
    }
  }
  return Array.from(expanded);
}

export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
