import { and, eq, exists, gte, isNotNull, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { landDetails, listings, users } from '../database/schema/index.js';
import type { Database } from '../database/database.module.js';
import type { SearchSort } from './search.dto.js';
import type { SearchFilterSpec } from './search.rules.js';

export const isVip = sql`coalesce(${listings.vipUntil} > now(), false)`;

const featureColumn = {
  hasWater: landDetails.hasWater,
  hasDocument: landDetails.hasDocument,
  nearRoad: landDetails.nearRoad,
  hasPower: landDetails.hasPower,
} as const;

// Bare az_fold(column) so the expression indexes in search.sql apply; az_fold is STRICT, so a NULL
// other_text simply does not match.
const foldedText = [
  sql`az_fold(${listings.title})`,
  sql`az_fold(${listings.description})`,
  sql`az_fold(${listings.otherText})`,
];

/** Listings of deleted or blocked accounts stay out of public results. */
export function sellerVisible(db: Database): SQL {
  return exists(
    db
      .select({ one: sql`1` })
      .from(users)
      .where(and(eq(users.id, listings.userId), isNull(users.deletedAt), isNull(users.blockedAt))),
  );
}

/** WHERE conditions for active listings matching a filter spec; every value is a bound parameter. */
export function whereForSpec(db: Database, spec: SearchFilterSpec): SQL[] {
  const where: SQL[] = [eq(listings.status, 'active'), sellerVisible(db)];
  if (spec.category) where.push(eq(listings.category, spec.category));
  if (spec.dealType) where.push(eq(listings.dealType, spec.dealType));
  if (spec.typeId !== undefined) where.push(eq(listings.typeId, spec.typeId));
  if (spec.districtId !== undefined) where.push(eq(listings.districtId, spec.districtId));
  if (spec.priceTotalMinQ !== undefined) where.push(gte(listings.priceTotalQ, spec.priceTotalMinQ));
  if (spec.priceTotalMaxQ !== undefined) where.push(lte(listings.priceTotalQ, spec.priceTotalMaxQ));

  if (spec.unitPrice) {
    where.push(eq(listings.unit, spec.unitPrice.unit), isNotNull(listings.priceUnitQ));
    if (spec.unitPrice.minQ !== undefined) where.push(gte(listings.priceUnitQ, spec.unitPrice.minQ));
    if (spec.unitPrice.maxQ !== undefined) where.push(lte(listings.priceUnitQ, spec.unitPrice.maxQ));
  }

  if (spec.areaRanges.length) {
    const ranges = spec.areaRanges.map((r) => {
      const parts: SQL[] = [eq(listings.unit, r.unit)];
      if (r.min !== undefined) parts.push(gte(listings.quantity, String(r.min)));
      if (r.max !== undefined) parts.push(lte(listings.quantity, String(r.max)));
      return and(...parts)!;
    });
    where.push(or(...ranges)!);
  }

  if (spec.features.length) {
    const flags = spec.features.map((f) => eq(featureColumn[f], true));
    where.push(
      exists(db.select({ one: sql`1` }).from(landDetails).where(and(eq(landDetails.listingId, listings.id), ...flags))),
    );
  }

  for (const pattern of spec.textPatterns) {
    // The pattern is folded by the same SQL function as the columns, so both sides always agree.
    where.push(or(...foldedText.map((col) => sql`${col} ilike az_fold(${pattern})`))!);
  }
  return where;
}

/** Default order keeps paid VIP listings on top, then the most recently bumped. */
export function orderForSort(sort: SearchSort): SQL[] {
  switch (sort) {
    case 'price_asc':
      return [sql`${listings.priceTotalQ} asc nulls last`, sql`${listings.id} desc`];
    case 'price_desc':
      return [sql`${listings.priceTotalQ} desc nulls last`, sql`${listings.id} desc`];
    case 'unit_price_asc':
      return [sql`${listings.priceUnitQ} asc nulls last`, sql`${listings.id} desc`];
    case 'newest':
      return [sql`${isVip} desc`, sql`${listings.bumpedAt} desc`, sql`${listings.id} desc`];
  }
}
