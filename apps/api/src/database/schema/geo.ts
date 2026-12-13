// Tables for the geo module. Export them here; database/schema/index.ts re-exports this file.
import { pgTable, smallint, integer, varchar, geometry, pgEnum, index, uniqueIndex } from 'drizzle-orm/pg-core';

export const districtKindEnum = pgEnum('district_kind', ['city', 'rayon']);

/** Seeded from src/geo/geo.sql; ids are fixed so listings.district_id stays stable across environments. */
export const districts = pgTable('districts', {
  id: smallint('id').primaryKey(),
  slug: varchar('slug', { length: 40 }).notNull().unique(),
  nameAz: varchar('name_az', { length: 60 }).notNull(),
  nameRu: varchar('name_ru', { length: 60 }).notNull(),
  kind: districtKindEnum('kind').notNull(),
  center: geometry('center', { type: 'point', mode: 'xy', srid: 4326 }),
  sort: smallint('sort').notNull().default(100),
});

export const villages = pgTable(
  'villages',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    districtId: smallint('district_id').notNull().references(() => districts.id),
    nameAz: varchar('name_az', { length: 80 }).notNull(),
    nameRu: varchar('name_ru', { length: 80 }),
    /** Lowercased ASCII-folded names (see foldName) so "seki" finds "Şəki" and "ёлки" finds "елки". */
    nameAzFolded: varchar('name_az_folded', { length: 80 }).notNull(),
    nameRuFolded: varchar('name_ru_folded', { length: 80 }),
    center: geometry('center', { type: 'point', mode: 'xy', srid: 4326 }),
  },
  (t) => [
    uniqueIndex('villages_district_name_uq').on(t.districtId, t.nameAz),
    index('villages_az_prefix_idx').on(t.districtId, t.nameAzFolded.op('varchar_pattern_ops')),
    index('villages_ru_prefix_idx').on(t.districtId, t.nameRuFolded.op('varchar_pattern_ops')),
  ],
);
