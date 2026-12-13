// Tables for the translation module. Export them here; database/schema/index.ts re-exports this file.
import { pgTable, uuid, varchar, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

/** Machine-translation cache keyed by sha256 of the source text, so identical texts are paid for once. */
export const translations = pgTable(
  'translations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sourceHash: varchar('source_hash', { length: 64 }).notNull(),
    targetLang: varchar('target_lang', { length: 2 }).notNull(),
    text: text('text').notNull(),
    provider: varchar('provider', { length: 20 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('translations_source_target_uq').on(t.sourceHash, t.targetLang)],
);
