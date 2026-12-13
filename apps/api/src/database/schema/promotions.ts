// Tables for the promotions module. Export them here; database/schema/index.ts re-exports this file.
import { bigint, index, pgEnum, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { listings } from './listings.js';
import { users } from './users.js';

export const promotionTypeEnum = pgEnum('promotion_type', ['bump', 'vip7', 'vip30']);
export const promotionStatusEnum = pgEnum('promotion_status', ['pending', 'active', 'expired', 'cancelled']);
export const paymentStatusEnum = pgEnum('payment_status', ['created', 'succeeded', 'failed', 'refunded']);

export const promotions = pgTable(
  'promotions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // No cascade: promotions back payment records, so a paid-for listing must be archived, not deleted.
    listingId: uuid('listing_id').notNull().references(() => listings.id),
    userId: uuid('user_id').notNull().references(() => users.id),
    type: promotionTypeEnum('type').notNull(),
    status: promotionStatusEnum('status').notNull().default('pending'),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    lastAutoBumpAt: timestamp('last_auto_bump_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('promotions_listing_idx').on(t.listingId),
    index('promotions_status_ends_idx').on(t.status, t.endsAt),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id),
    promotionId: uuid('promotion_id').notNull().unique().references(() => promotions.id),
    amountQ: bigint('amount_q', { mode: 'number' }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('AZN'),
    provider: varchar('provider', { length: 20 }).notNull(),
    providerRef: varchar('provider_ref', { length: 120 }).unique(),
    status: paymentStatusEnum('status').notNull().default('created'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('payments_user_created_idx').on(t.userId, t.createdAt)],
);
