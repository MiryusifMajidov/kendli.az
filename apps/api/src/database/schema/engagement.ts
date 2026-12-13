// Tables for the engagement module. Export them here; database/schema/index.ts re-exports this file.
import {
  pgTable, uuid, varchar, boolean, timestamp, pgEnum, bigint, integer, date, primaryKey, index, type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { users } from './users.js';
import { listings } from './listings.js';

export const likes = pgTable(
  'likes',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.listingId] }),
    index('likes_listing_idx').on(t.listingId),
    index('likes_user_created_idx').on(t.userId, t.createdAt),
  ],
);

export const saves = pgTable(
  'saves',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.listingId] }),
    index('saves_listing_idx').on(t.listingId, t.createdAt),
    index('saves_user_created_idx').on(t.userId, t.createdAt),
  ],
);

export const comments = pgTable(
  'comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id),
    body: varchar('body', { length: 500 }).notNull(),
    lang: varchar('lang', { length: 2 }).notNull(),
    /** Replies are one level deep: parent_id always points at a top-level comment. */
    parentId: uuid('parent_id').references((): AnyPgColumn => comments.id, { onDelete: 'cascade' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    /** True when the listing owner removed someone else's comment (shown differently to moderators). */
    deletedByOwner: boolean('deleted_by_owner').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('comments_listing_created_idx').on(t.listingId, t.createdAt)],
);

export const listingEventTypeEnum = pgEnum('listing_event_type', [
  'view', 'phone_click', 'whatsapp_click', 'message_start', 'share',
]);

/** Raw interaction log; kept 90 days, rolled up hourly into listing_stats_daily. */
export const listingEvents = pgTable(
  'listing_events',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    type: listingEventTypeEnum('type').notNull(),
    viewerHash: varchar('viewer_hash', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('listing_events_listing_created_idx').on(t.listingId, t.createdAt),
    index('listing_events_created_idx').on(t.createdAt),
  ],
);

/** Per-listing daily counters; `day` is the calendar day in Asia/Baku. */
export const listingStatsDaily = pgTable(
  'listing_stats_daily',
  {
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    views: integer('views').notNull().default(0),
    phoneClicks: integer('phone_clicks').notNull().default(0),
    whatsappClicks: integer('whatsapp_clicks').notNull().default(0),
    messages: integer('messages').notNull().default(0),
    shares: integer('shares').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.listingId, t.day] })],
);
