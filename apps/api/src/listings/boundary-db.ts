import { BadRequestException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Database } from '../database/database.module.js';
import { boundaryGeometry, normalizeBoundary, type LngLat } from './boundary.js';

export interface ValidBoundary {
  /** Closed ring, ready for boundaryGeometry(). */
  ring: LngLat[];
  /** Used as the listing pin when the seller did not place one. */
  centroid: { lng: number; lat: number };
}

/**
 * Runs the pure checks, then asks PostGIS whether the ring is a valid polygon (no self-intersections).
 * Every failure is 400 { code: 'invalid_boundary', reason }.
 */
export async function validateBoundary(db: Database, points: readonly LngLat[]): Promise<ValidBoundary> {
  const check = normalizeBoundary(points);
  if (!check.ok) throw new BadRequestException({ code: 'invalid_boundary', reason: check.reason });
  const res = await db.execute<{ valid: boolean; lng: number; lat: number }>(sql`
    select ST_IsValid(g) as valid, ST_X(ST_Centroid(g)) as lng, ST_Y(ST_Centroid(g)) as lat
    from (select ${boundaryGeometry(check.ring)} as g) s`);
  const row = res.rows[0];
  if (!row?.valid) throw new BadRequestException({ code: 'invalid_boundary', reason: 'self_intersecting' });
  return { ring: check.ring, centroid: { lng: Number(row.lng), lat: Number(row.lat) } };
}
