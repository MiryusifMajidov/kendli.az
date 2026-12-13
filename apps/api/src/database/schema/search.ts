// Tables for the search module. Export them here; database/schema/index.ts re-exports this file.
import { index, integer, jsonb, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './users.js';

/**
 * A user's stored filter set. `query` holds the validated search filters (same shape as
 * GET /search/listings without paging); `last_notified_at` is the high-water mark for match alerts.
 */
export const savedSearches = pgTable(
  'saved_searches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    label: varchar('label', { length: 60 }).notNull(),
    query: jsonb('query').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastNotifiedAt: timestamp('last_notified_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('saved_searches_user_idx').on(t.userId, t.createdAt)],
);

/**
 * Anonymous popular searches for suggestions: one row per normalised query. Never holds who searched
 * (no user id, IP or phone); repeat searches from one address count once per hour (Redis, hashed).
 */
export const searchQueries = pgTable(
  'search_queries',
  {
    /** normalizeQuery(q): folded, transliterated, single-spaced. */
    qFolded: varchar('q_folded', { length: 60 }).primaryKey(),
    /** The latest spelling as typed, shown in suggestions. */
    display: varchar('display', { length: 60 }).notNull(),
    count: integer('count').notNull().default(1),
    /** Total results of the latest logged search for it; 0 hides it from suggestions. */
    resultsCount: integer('results_count').notNull().default(0),
    lastSeen: timestamp('last_seen', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('search_queries_trgm').using('gin', t.qFolded.op('gin_trgm_ops')),
    index('search_queries_popular_idx').on(t.count),
  ],
);
