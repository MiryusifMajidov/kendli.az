import { pgTable, primaryKey, uuid, varchar, smallint, timestamp, pgEnum, real, boolean, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const langEnum = pgEnum('lang', ['az', 'ru']);
export const roleEnum = pgEnum('user_role', ['user', 'moderator', 'admin']);

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** E.164, e.g. +994501234567. Null for accounts created with Google. */
  phone: varchar('phone', { length: 16 }).unique(),
  name: varchar('name', { length: 80 }),
  avatarUrl: varchar('avatar_url', { length: 512 }),
  lang: langEnum('lang').notNull().default('az'),
  fontScale: real('font_scale').notNull().default(1.15),
  /** 0 = signed up only, 1 = 30 days without upheld reports, 2 = ID verified (badge) */
  verifiedLevel: smallint('verified_level').notNull().default(0),
  role: roleEnum('role').notNull().default('user'),
  blockedAt: timestamp('blocked_at', { withTimezone: true }),
  /** Pre-launch sample sellers (scripts/demo). Their phone is never revealed; remove them before the public launch. */
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
});

export const identityProviderEnum = pgEnum('identity_provider', ['google', 'apple']);

/** Google / Apple accounts that sign in to a user. Rows are removed when the user deletes the account. */
export const userIdentities = pgTable(
  'user_identities',
  {
    provider: identityProviderEnum('provider').notNull(),
    /** The provider's permanent account id ("sub"). Never match on email: it can change hands. */
    subject: varchar('subject', { length: 255 }).notNull(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** Shown to the owner and used by staff to find an account; only stored when the provider verified it. */
    email: varchar('email', { length: 320 }),
    /** Apple only: kept for one purpose, to be revoked when the account is deleted. */
    refreshToken: varchar('refresh_token', { length: 1024 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.subject] }), index('user_identities_user_idx').on(t.userId)],
);

export const verificationStatusEnum = pgEnum('verification_status', ['pending', 'approved', 'rejected']);

/** ID-document checks that lift a seller to verified level 2. Images live in the private bucket prefix. */
export const verificationRequests = pgTable(
  'verification_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id),
    frontKey: varchar('front_key', { length: 200 }).notNull(),
    selfieKey: varchar('selfie_key', { length: 200 }).notNull(),
    status: verificationStatusEnum('status').notNull().default('pending'),
    reason: varchar('reason', { length: 300 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => users.id),
  },
  (t) => [
    index('verification_requests_user_idx').on(t.userId, t.createdAt),
    // At most one open request per user, enforced by the database as well as the service.
    uniqueIndex('verification_requests_one_pending').on(t.userId).where(sql`${t.status} = 'pending'`),
  ],
);
