import { describe, expect, it } from 'vitest';
import {
  BOUNDARY_MAX_POINTS, BoundaryInput, approxAreaSqM, boundaryFromGeoJson, boundaryGeoJson, normalizeBoundary,
  sotFromSquareMeters, type LngLat,
} from './boundary.js';

/** About 42 m × 44.5 m near Şamaxı. */
const square: LngLat[] = [[48.6, 40.6], [48.6005, 40.6], [48.6005, 40.6004], [48.6, 40.6004]];

describe('normalizeBoundary', () => {
  it('closes an open ring', () => {
    const r = normalizeBoundary(square);
    expect(r).toEqual({ ok: true, ring: [...square, square[0]] });
  });

  it('accepts a ring the client already closed without doubling the closing point', () => {
    const r = normalizeBoundary([...square, square[0]]);
    expect(r.ok && r.ring).toHaveLength(5);
  });

  it('drops consecutive duplicate taps', () => {
    const r = normalizeBoundary([square[0], square[0], square[1], square[2], square[2], square[3]]);
    expect(r.ok && r.ring).toEqual([...square, square[0]]);
  });

  it('needs at least 3 distinct points', () => {
    expect(normalizeBoundary(square.slice(0, 2))).toEqual({ ok: false, reason: 'too_few_points' });
    expect(normalizeBoundary([square[0], square[1], square[0]])).toEqual({ ok: false, reason: 'too_few_points' });
  });

  it('allows at most 200 points', () => {
    const circle = (n: number): LngLat[] =>
      Array.from({ length: n }, (_, i) => [48.6 + 0.001 * Math.cos((2 * Math.PI * i) / n), 40.6 + 0.001 * Math.sin((2 * Math.PI * i) / n)]);
    expect(normalizeBoundary(circle(BOUNDARY_MAX_POINTS)).ok).toBe(true);
    expect(normalizeBoundary(circle(BOUNDARY_MAX_POINTS + 1))).toEqual({ ok: false, reason: 'too_many_points' });
  });

  it('rejects points outside Azerbaijan or swapped lat/lng', () => {
    expect(normalizeBoundary([[44.8, 41.7], [44.81, 41.7], [44.81, 42.0]])).toEqual({ ok: false, reason: 'outside_azerbaijan' });
    expect(normalizeBoundary(square.map(([lng, lat]) => [lat, lng] as LngLat))).toEqual({ ok: false, reason: 'outside_azerbaijan' });
    expect(normalizeBoundary([[Number.NaN, 40.6], [48.6, 40.6], [48.61, 40.61]])).toEqual({ ok: false, reason: 'outside_azerbaijan' });
  });

  it('rejects collinear points (no area)', () => {
    expect(normalizeBoundary([[48.6, 40.6], [48.601, 40.601], [48.602, 40.602]])).toEqual({ ok: false, reason: 'zero_area' });
  });
});

describe('area', () => {
  it('measures a 42 m × 44.5 m plot as about 18.8 sot', () => {
    const r = normalizeBoundary(square);
    if (!r.ok) throw new Error('expected a valid ring');
    const m2 = approxAreaSqM(r.ring);
    // 0.0005° lng × cos(40.6°) × 111.2 km ≈ 42.2 m; 0.0004° lat ≈ 44.5 m.
    expect(m2).toBeGreaterThan(1850);
    expect(m2).toBeLessThan(1900);
    expect(sotFromSquareMeters(m2)).toBeCloseTo(18.8, 0);
  });

  it('does not depend on winding direction', () => {
    const cw = normalizeBoundary([...square].reverse());
    const ccw = normalizeBoundary(square);
    if (!cw.ok || !ccw.ok) throw new Error('expected valid rings');
    expect(approxAreaSqM(cw.ring)).toBeCloseTo(approxAreaSqM(ccw.ring), 6);
  });

  it('rounds sot to one decimal', () => {
    expect(sotFromSquareMeters(1980)).toBe(19.8);
    expect(sotFromSquareMeters(1984.9)).toBe(19.8);
    expect(sotFromSquareMeters(1985)).toBe(19.9);
    expect(sotFromSquareMeters(10_000)).toBe(100);
  });
});

describe('GeoJSON round trip', () => {
  it('reads back the open ring the client sent', () => {
    const r = normalizeBoundary(square);
    if (!r.ok) throw new Error('expected a valid ring');
    expect(boundaryFromGeoJson(boundaryGeoJson(r.ring))).toEqual(square);
  });

  it('returns null for missing or non-polygon values', () => {
    expect(boundaryFromGeoJson(null)).toBeNull();
    expect(boundaryFromGeoJson('{"type":"Point","coordinates":[48.6,40.6]}')).toBeNull();
    expect(boundaryFromGeoJson('not json')).toBeNull();
  });
});

describe('BoundaryInput', () => {
  it('accepts [lng, lat] pairs and refuses other shapes', () => {
    expect(BoundaryInput.safeParse(square).success).toBe(true);
    expect(BoundaryInput.safeParse([{ lat: 40.6, lng: 48.6 }]).success).toBe(false);
    expect(BoundaryInput.safeParse([[48.6, 40.6, 0]]).success).toBe(false);
  });
});
