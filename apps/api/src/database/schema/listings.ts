import {
  pgTable, uuid, varchar, text, bigint, integer, numeric, boolean, timestamp, pgEnum, smallint, geometry, index, uniqueIndex, customType,
} from 'drizzle-orm/pg-core';
import { users } from './users.js';

export const categoryEnum = pgEnum('listing_category', ['land', 'machinery', 'market', 'service']);
export const dealEnum = pgEnum('deal_type', ['sale', 'rent']);
export const statusEnum = pgEnum('listing_status', ['pending', 'active', 'rejected', 'sold', 'archived']);

/** Types are data, not code: moderators add new ones (from "Digər" groups) without an app release. */
export const listingTypes = pgTable('listing_types', {
  id: smallint('id').primaryKey().generatedAlwaysAsIdentity(),
  category: categoryEnum('category').notNull(),
  slug: varchar('slug', { length: 48 }).notNull().unique(),
  nameAz: varchar('name_az', { length: 60 }).notNull(),
  nameRu: varchar('name_ru', { length: 60 }).notNull(),
  isOther: boolean('is_other').notNull().default(false),
  sort: smallint('sort').notNull().default(100),
  isActive: boolean('is_active').notNull().default(true),
});

export const listings = pgTable(
  'listings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id),
    category: categoryEnum('category').notNull(),
    typeId: smallint('type_id').references(() => listingTypes.id),
    /** What the seller typed when they chose "Digər". */
    otherText: varchar('other_text', { length: 40 }),
    dealType: dealEnum('deal_type').notNull().default('sale'),
    title: varchar('title', { length: 60 }).notNull(),
    description: text('description').notNull().default(''),
    lang: varchar('lang', { length: 2 }).notNull().default('az'),
    /** Money in qəpik. Both are stored; the server derives one from the other. */
    priceTotalQ: bigint('price_total_q', { mode: 'number' }),
    priceUnitQ: bigint('price_unit_q', { mode: 'number' }),
    unit: varchar('unit', { length: 8 }),
    /** How the seller typed the price: 'total' | 'unit' | 'negotiable' (service only, both prices null). Null on old rows. */
    priceMode: varchar('price_mode', { length: 10 }).$type<'total' | 'unit' | 'negotiable'>(),
    quantity: numeric('quantity', { precision: 14, scale: 3 }),
    districtId: integer('district_id'),
    village: varchar('village', { length: 80 }),
    location: geometry('location', { type: 'point', mode: 'xy', srid: 4326 }),
    /** Id the client made for its draft: sending the same draft again finds this listing instead of adding a copy. */
    clientId: uuid('client_id'),
    status: statusEnum('status').notNull().default('pending'),
    /** Reason of the latest moderator rejection; cleared when the listing is approved. */
    rejectionReason: varchar('rejection_reason', { length: 300 }),
    vipUntil: timestamp('vip_until', { withTimezone: true }),
    bumpedAt: timestamp('bumped_at', { withTimezone: true }).notNull().defaultNow(),
    viewsCount: integer('views_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('listings_feed_idx').on(t.status, t.vipUntil, t.bumpedAt),
    index('listings_category_idx').on(t.category, t.status, t.bumpedAt),
    index('listings_user_idx').on(t.userId),
    uniqueIndex('listings_user_client_uq').on(t.userId, t.clientId),
    index('listings_location_gist').using('gist', t.location),
  ],
);

export const listingPhotos = pgTable('listing_photos', {
  id: uuid('id').primaryKey().defaultRandom(),
  listingId: uuid('listing_id').notNull().references(() => listings.id, { onDelete: 'cascade' }),
  objectKey: varchar('object_key', { length: 200 }).notNull(),
  position: smallint('position').notNull().default(0),
  width: integer('width'),
  height: integer('height'),
}, (t) => [index('listing_photos_listing_idx').on(t.listingId, t.position)]);

/**
 * PostGIS polygon in WGS 84. drizzle's geometry() builder only knows points (it emitted geometry(point) and
 * its decoder throws on anything else), so the column is declared by hand. Values are written as SQL
 * (ST_GeomFromGeoJSON) and read with ST_AsGeoJSON; the raw value is the hex EWKB string.
 */
const polygon4326 = customType<{ data: string; driverData: string }>({
  dataType: () => 'geometry(Polygon,4326)',
});

export const landDetails = pgTable('land_details', {
  listingId: uuid('listing_id').primaryKey().references(() => listings.id, { onDelete: 'cascade' }),
  propertyType: varchar('property_type', { length: 32 }),
  landCategory: varchar('land_category', { length: 32 }),
  hasWater: boolean('has_water').notNull().default(false),
  hasDocument: boolean('has_document').notNull().default(false),
  nearRoad: boolean('near_road').notNull().default(false),
  hasPower: boolean('has_power').notNull().default(false),
  boundary: polygon4326('boundary'),
});

export const machineryDetails = pgTable('machinery_details', {
  listingId: uuid('listing_id').primaryKey().references(() => listings.id, { onDelete: 'cascade' }),
  brand: varchar('brand', { length: 40 }),
  model: varchar('model', { length: 40 }),
  year: smallint('year'),
  condition: varchar('condition', { length: 12 }),
  engineHours: integer('engine_hours'),
  withDriver: boolean('with_driver'),
});

export const marketDetails = pgTable('market_details', {
  listingId: uuid('listing_id').primaryKey().references(() => listings.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 8 }).notNull(),
  productName: varchar('product_name', { length: 60 }),
  wholesale: boolean('wholesale'),
  minOrder: varchar('min_order', { length: 30 }),
  delivery: boolean('delivery'),
  breed: varchar('breed', { length: 40 }),
  ageMonths: smallint('age_months'),
  sex: varchar('sex', { length: 6 }),
  weightKg: integer('weight_kg'),
  vaccinated: boolean('vaccinated'),
});

export const serviceDetails = pgTable('service_details', {
  listingId: uuid('listing_id').primaryKey().references(() => listings.id, { onDelete: 'cascade' }),
  priceBasis: varchar('price_basis', { length: 8 }).notNull(),
  ownEquipment: boolean('own_equipment').notNull().default(false),
});
