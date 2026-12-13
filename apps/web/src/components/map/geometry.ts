import type { LatLng } from "./MapView";

/**
 * Plot outline maths shared by the post wizard and the listing page. Mirrors the API's checks
 * (apps/api/src/listings/boundary.ts) so a drawn plot is rejected before it is ever sent.
 */

export const BOUNDARY_MIN_POINTS = 3;
export const BOUNDARY_MAX_POINTS = 200;
/** Same box the API accepts for boundary points (Naxçıvan included). */
const AZ_BBOX = { minLat: 38.3, maxLat: 41.95, minLng: 44.7, maxLng: 50.6 };
const EARTH_RADIUS_M = 6_371_008.8;

export type BoundaryReason = "too_few_points" | "too_many_points" | "outside_azerbaijan" | "zero_area" | "self_intersecting";

/** Planar area in m² on a local equirectangular projection: well under 1% off for village-sized plots. */
export function approxAreaSqM(points: readonly LatLng[]): number {
  if (points.length < 3) return 0;
  const toRad = Math.PI / 180;
  const meanLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
  const kx = Math.cos(meanLat * toRad) * EARTH_RADIUS_M * toRad;
  const ky = EARTH_RADIUS_M * toRad;
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    twice += a.lng * kx * (b.lat * ky) - b.lng * kx * (a.lat * ky);
  }
  return Math.abs(twice) / 2;
}

/** 1 sot = 100 m², rounded to 0.1. */
export function sotFromSqM(m2: number): number {
  return Math.round((m2 / 100) * 10) / 10;
}

function cross(o: LatLng, a: LatLng, b: LatLng) {
  return (a.lng - o.lng) * (b.lat - o.lat) - (a.lat - o.lat) * (b.lng - o.lng);
}

function segmentsCross(p1: LatLng, p2: LatLng, q1: LatLng, q2: LatLng): boolean {
  const d1 = cross(q1, q2, p1);
  const d2 = cross(q1, q2, p2);
  const d3 = cross(p1, p2, q1);
  const d4 = cross(p1, p2, q2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** True when two non-neighbouring sides of the closed outline cross (a "bow tie"). */
export function selfIntersects(points: readonly LatLng[]): boolean {
  const n = points.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a1 = points[i];
    const a2 = points[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Sides that share a corner always touch.
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
      if (segmentsCross(a1, a2, points[j], points[(j + 1) % n])) return true;
    }
  }
  return false;
}

/** Consecutive duplicate taps are dropped, as the API does. */
export function cleanOutline(points: readonly LatLng[]): LatLng[] {
  const out: LatLng[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || last.lat !== p.lat || last.lng !== p.lng) out.push(p);
  }
  if (out.length > 1 && out[0].lat === out[out.length - 1].lat && out[0].lng === out[out.length - 1].lng) out.pop();
  return out;
}

/** The first rule the outline breaks, or null when the API will accept it. */
export function checkOutline(points: readonly LatLng[]): BoundaryReason | null {
  const pts = cleanOutline(points);
  if (pts.length < BOUNDARY_MIN_POINTS) return "too_few_points";
  if (pts.length > BOUNDARY_MAX_POINTS) return "too_many_points";
  if (pts.some((p) => p.lat < AZ_BBOX.minLat || p.lat > AZ_BBOX.maxLat || p.lng < AZ_BBOX.minLng || p.lng > AZ_BBOX.maxLng)) return "outside_azerbaijan";
  if (approxAreaSqM(pts) < 1) return "zero_area";
  if (selfIntersects(pts)) return "self_intersecting";
  return null;
}

/** "19,8 sot" below 100 sot, "1,25 hektar" from 100 sot (1 ha = 100 sot). */
export function plotAreaText(sot: number, lang: "az" | "ru", units: { sot: string; ha: string }): string {
  const locale = lang === "ru" ? "ru-RU" : "az-AZ";
  if (sot >= 100) return `${(sot / 100).toLocaleString(locale, { maximumFractionDigits: 2 })} ${units.ha}`;
  return `${sot.toLocaleString(locale, { maximumFractionDigits: 1 })} ${units.sot}`;
}

/** [lng, lat] pairs as the API wants them. */
export function toLngLat(points: readonly LatLng[]): [number, number][] {
  return cleanOutline(points).map((p) => [p.lng, p.lat]);
}

export function fromLngLat(ring: unknown): LatLng[] | null {
  if (!Array.isArray(ring)) return null;
  const pts = ring
    .filter((p): p is [number, number] => Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number")
    .map(([lng, lat]) => ({ lat, lng }));
  return pts.length >= 3 ? pts : null;
}

export function centroidOf(points: readonly LatLng[]): LatLng {
  const n = points.length;
  return { lat: points.reduce((s, p) => s + p.lat, 0) / n, lng: points.reduce((s, p) => s + p.lng, 0) / n };
}
