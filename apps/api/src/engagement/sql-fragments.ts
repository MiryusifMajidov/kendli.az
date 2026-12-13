import { sql, type AnyColumn } from 'drizzle-orm';
import { BAKU_TZ } from './engagement.logic.js';

/** Timestamp text with microseconds, so keyset cursors do not lose precision through JS Dates. */
export const cursorTimestamp = (col: AnyColumn) =>
  sql<string>`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Midnight of the current Baku calendar day, as timestamptz. */
export const startOfBakuToday = sql`(date_trunc('day', now() at time zone ${BAKU_TZ}) at time zone ${BAKU_TZ})`;
