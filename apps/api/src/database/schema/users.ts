import { pgTable, uuid, varchar, smallint, timestamp, pgEnum, real } from 'drizzle-orm/pg-core';

export const langEnum = pgEnum('lang', ['az', 'ru']);
export const roleEnum = pgEnum('user_role', ['user', 'moderator', 'admin']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** E.164, e.g. +994501234567 */
  phone: varchar('phone', { length: 16 }).notNull().unique(),
  name: varchar('name', { length: 80 }),
  avatarUrl: varchar('avatar_url', { length: 512 }),
  lang: langEnum('lang').notNull().default('az'),
  fontScale: real('font_scale').notNull().default(1.15),
  /** 0 = phone only, 1 = 30 days without upheld reports, 2 = ID verified (badge) */
  verifiedLevel: smallint('verified_level').notNull().default(0),
  role: roleEnum('role').notNull().default('user'),
  blockedAt: timestamp('blocked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});
export {};
