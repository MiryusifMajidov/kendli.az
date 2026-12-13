import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { Cursor } from './moderation.rules.js';

/**
 * Cursor timestamps travel as ISO text with microseconds. A JS Date keeps only milliseconds, which
 * would make keyset pages repeat or skip rows created within the same millisecond.
 */
export const isoMicros = (col: AnyPgColumn) =>
  sql<string>`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Rows strictly after the cursor in (timestamp, id) order; parameters are bound, never concatenated. */
export function pastCursor(tsCol: AnyPgColumn, idCol: AnyPgColumn, c: Cursor, direction: 'asc' | 'desc'): SQL {
  return direction === 'asc'
    ? sql`(${tsCol}, ${idCol}) > (${c.t}::timestamptz, ${c.id}::uuid)`
    : sql`(${tsCol}, ${idCol}) < (${c.t}::timestamptz, ${c.id}::uuid)`;
}
