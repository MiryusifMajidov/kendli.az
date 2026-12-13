// Tables for the moderation module. Export them here; database/schema/index.ts re-exports this file.
import { index, pgEnum, pgTable, primaryKey, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './users.js';
import { listings } from './listings.js';

export const reportTargetEnum = pgEnum('report_target_type', ['listing', 'comment', 'user', 'message']);
export const reportReasonEnum = pgEnum('report_reason', [
  'fraud', 'fake', 'sold', 'wrong_price', 'wrong_category', 'offensive', 'other',
]);
export const reportStatusEnum = pgEnum('report_status', ['open', 'upheld', 'dismissed']);

/** User complaints. target_user_id is resolved server-side so moderators can see repeat offenders. */
export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reporterId: uuid('reporter_id').notNull().references(() => users.id),
    targetType: reportTargetEnum('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    targetUserId: uuid('target_user_id').notNull().references(() => users.id),
    reason: reportReasonEnum('reason').notNull(),
    note: varchar('note', { length: 500 }),
    status: reportStatusEnum('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    decidedBy: uuid('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('reports_reporter_target_uq').on(t.reporterId, t.targetType, t.targetId),
    index('reports_target_idx').on(t.targetType, t.targetId, t.status),
    index('reports_status_created_idx').on(t.status, t.createdAt),
    index('reports_target_user_idx').on(t.targetUserId),
  ],
);

/** Why a listing needs a moderator's eye. One row per (listing, code); detail explains the hit. */
export const listingFlags = pgTable(
  'listing_flags',
  {
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    code: varchar('code', { length: 40 }).notNull(),
    detail: varchar('detail', { length: 300 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.listingId, t.code] })],
);
