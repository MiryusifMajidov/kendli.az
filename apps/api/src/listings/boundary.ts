import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

/**
 * Land plot boundaries drawn by sellers on the map. Pure checks run in TypeScript first (point count,
 * Azerbaijan bbox, closure, degenerate shapes); PostGIS then rejects self-intersecting rings (ST_IsValid).
 * Points travel as [lng, lat] pairs, the GeoJSON order.
 */
export type LngLat = [number, number];

export const BOUNDARY_MIN_POINTS = 3;
export const BOUNDARY_MAX_POINTS = 200;
/** Generous box around Azerbaijan (Naxçıvan included). */
export const AZ_BBOX = { minLat: 38.3, maxLat: 41.95, minLng: 44.7, maxLng: 50.6 } as const;
/** Anything smaller than one square metre is a mis-tap, not a plot. */
const MIN_AREA_M2 = 1;
const EARTH_RADIUS_M = 6_371_008.8;
const SQ_M_PER_SOT = 100;

/** Request shape only; the geometry rules are checked by normalizeBoundary so every failure is invalid_boundary. */
export const BoundaryInput = z
  .array(z.tuple([z.number(), z.number()]))
  // One extra point is allowed for clients that close the ring themselves.
  .max(BOUNDARY_MAX_POINTS + 1);

export type BoundaryProblem = 'too_few_points' | 'too_many_points' | 'outside_azerbaijan' | 'zero_area';

export type BoundaryCheck = { ok: true; ring: LngLat[] } | { ok: false; reason: BoundaryProblem };

const samePoint = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1];

/**
 * Validates the drawn points and returns a closed ring (first point repeated at the end).
 * A ring the client already closed is accepted; consecutive duplicate taps are dropped.
 */
export function normalizeBoundary(points: readonly LngLat[]): BoundaryCheck {
  const open: LngLat[] = [];
  for (const p of points) {
    if (open.length === 0 || !samePoint(open[open.length - 1], p)) open.push([p[0], p[1]]);
  }
  if (open.length > 1 && samePoint(open[0], open[open.length - 1])) open.pop();

  if (open.length < BOUNDARY_MIN_POINTS) return { ok: false, reason: 'too_few_points' };
  if (open.length > BOUNDARY_MAX_POINTS) return { ok: false, reason: 'too_many_points' };
  for (const [lng, lat] of open) {
    if (
      !Number.isFinite(lng) || !Number.isFinite(lat) ||
      lat < AZ_BBOX.minLat || lat > AZ_BBOX.maxLat || lng < AZ_BBOX.minLng || lng > AZ_BBOX.maxLng
    ) {
      return { ok: false, reason: 'outside_azerbaijan' };
    }
  }
  const ring: LngLat[] = [...open, open[0]];
  if (approxAreaSqM(ring) < MIN_AREA_M2) return { ok: false, reason: 'zero_area' };
  return { ok: true, ring };
}

/**
 * Planar area of a closed ring on a local equirectangular projection. Good to well under 1% for
 * village-sized plots; the stored figure comes from PostGIS (ST_Area on geography) instead.
 */
export function approxAreaSqM(ring: readonly LngLat[]): number {
  if (ring.length < 4) return 0;
  const toRad = Math.PI / 180;
  const meanLat = ring.slice(0, -1).reduce((s, p) => s + p[1], 0) / (ring.length - 1);
  const kx = Math.cos(meanLat * toRad) * EARTH_RADIUS_M * toRad;
  const ky = EARTH_RADIUS_M * toRad;
  let twice = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = [ring[i][0] * kx, ring[i][1] * ky];
    const [x2, y2] = [ring[i + 1][0] * kx, ring[i + 1][1] * ky];
    twice += x1 * y2 - x2 * y1;
  }
  return Math.abs(twice) / 2;
}

/** Square metres to sot (1 sot = 100 m²), rounded to 0.1. */
export function sotFromSquareMeters(m2: number): number {
  return Math.round((m2 / SQ_M_PER_SOT) * 10) / 10;
}

/** GeoJSON Polygon text for a closed ring. */
export function boundaryGeoJson(ring: readonly LngLat[]): string {
  return JSON.stringify({ type: 'Polygon', coordinates: [ring] });
}

/** The ring as a PostGIS geometry; the GeoJSON is a bound parameter, never concatenated. */
export function boundaryGeometry(ring: readonly LngLat[]): SQL {
  return sql`ST_SetSRID(ST_GeomFromGeoJSON(${boundaryGeoJson(ring)}), 4326)`;
}

/**
 * Reads ST_AsGeoJSON output back into the open [lng, lat] list clients sent (closing point dropped).
 * Returns null for anything that is not a polygon.
 */
export function boundaryFromGeoJson(text: string | null | undefined): LngLat[] | null {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as { type?: unknown; coordinates?: unknown };
    if (parsed.type !== 'Polygon' || !Array.isArray(parsed.coordinates) || !Array.isArray(parsed.coordinates[0])) return null;
    const ring = (parsed.coordinates[0] as unknown[]).filter(
      (p): p is LngLat => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number',
    ).map((p) => [p[0], p[1]] as LngLat);
    if (ring.length > 1 && samePoint(ring[0], ring[ring.length - 1])) ring.pop();
    return ring.length >= BOUNDARY_MIN_POINTS ? ring : null;
  } catch {
    return null;
  }
}
