// Tables for the chat module. Export them here; database/schema/index.ts re-exports this file.
import { sql } from 'drizzle-orm';
import {
  pgTable, uuid, varchar, smallint, timestamp, pgEnum, index, uniqueIndex, primaryKey,
} from 'drizzle-orm/pg-core';
import { users } from './users.js';
import { listings } from './listings.js';

export const messageTypeEnum = pgEnum('message_type', ['text', 'voice', 'image']);

/** One thread per (listing, buyer). The seller is denormalised so inbox queries need no listing join. */
export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
    buyerId: uuid('buyer_id').notNull().references(() => users.id),
    sellerId: uuid('seller_id').notNull().references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('conversations_listing_buyer_uq').on(t.listingId, t.buyerId),
    index('conversations_buyer_idx').on(t.buyerId, t.lastMessageAt),
    index('conversations_seller_idx').on(t.sellerId, t.lastMessageAt),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id').notNull().references(() => conversations.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id').notNull().references(() => users.id),
    type: messageTypeEnum('type').notNull(),
    body: varchar('body', { length: 2000 }),
    mediaKey: varchar('media_key', { length: 200 }),
    durationS: smallint('duration_s'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (t) => [
    index('messages_conversation_created_idx').on(t.conversationId, t.createdAt),
    // Unread counters only ever scan unread rows.
    index('messages_unread_idx').on(t.conversationId, t.senderId).where(sql`${t.readAt} is null`),
  ],
);

export const userBlocks = pgTable(
  'user_blocks',
  {
    blockerId: uuid('blocker_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index('user_blocks_blocked_idx').on(t.blockedId)],
);
