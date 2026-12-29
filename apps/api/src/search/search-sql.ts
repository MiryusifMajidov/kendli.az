import { and, eq, exists, gte, isNotNull, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { landDetails, listings, users } from '../database/schema/index.js';
import type { Database } from '../database/database.module.js';
import type { SearchSort } from './search.dto.js';
import { LARGE_UNITS, unitPriceRanges, type SearchFilterSpec } from './search.rules.js';
import type { TextTerm } from './smart-search.rules.js';

export const isVip = sql`coalesce(${listings.vipUntil} > now(), false)`;

const featureColumn = {
  hasWater: landDetails.hasWater,
  hasDocument: landDetails.hasDocument,
  nearRoad: landDetails.nearRoad,
  hasPower: landDetails.hasPower,
} as const;

/**
 * The normalised searchable text of a listing (title, description, Digər text): az_fold + Cyrillic
 * transliteration. Written exactly like the expression index listings_search_doc_trgm so it applies.
 */
export const searchDoc = sql`listing_search_doc(${listings.title}, ${listings.description}, ${listings.otherText})`;

const docMatches = (pattern: string) => sql`${searchDoc} ~ ${pattern}`;
/** The title alone: a word found in the title ranks above the same word found only in the description. */
const titleDoc = sql`public.az_search(${listings.title})`;
const titleMatches = (pattern: string) => sql`${titleDoc} ~ ${pattern}`;

/**
 * A query word matches by its own stem, a synonym, or (for typos) pg_trgm word similarity. The <%
 * operator uses pg_trgm.word_similarity_threshold, which SearchService lowers for the transaction;
 * elsewhere (saved-search alerts) the stricter default applies.
 */
export function termCondition(t: TextTerm): SQL {
  const parts = [docMatches(t.exact), ...t.synonyms.map(docMatches), ...(t.typoSynonyms ?? []).map(docMatches)];
  if (t.fuzzy) parts.push(sql`${t.fuzzy} <% ${searchDoc}`);
  return or(...parts)!;
}

/** Relevance: per word 3 for its own stem, 2 for a synonym, 1 for a typo match. */
export function relevanceOf(terms: TextTerm[]): SQL {
  const perWord = terms.map((t) => {
    const branches = [sql`when ${docMatches(t.exact)} then 3`];
    if (t.synonyms.length) branches.push(sql`when ${or(...t.synonyms.map(docMatches))} then 2`);
    const typo = [...(t.typoSynonyms ?? []).map(docMatches), ...(t.fuzzy ? [sql`${t.fuzzy} <% ${searchDoc}`] : [])];
    if (typo.length) branches.push(sql`when ${or(...typo)} then 1`);
    const inTitle = [titleMatches(t.exact), ...t.synonyms.map(titleMatches), ...(t.typoSynonyms ?? []).map(titleMatches), ...(t.fuzzy ? [sql`${t.fuzzy} <% ${titleDoc}`] : [])];
    return sql`((case ${sql.join(branches, sql` `)} else 0 end) + (case when ${or(...inTitle)} then 2 else 0 end))`;
  });
  return perWord.length ? sql.join(perWord, sql` + `) : sql`0`;
}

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
    const ranges = unitPriceRanges(spec.unitPrice).map((r) => {
      const parts: SQL[] = [eq(listings.unit, r.unit)];
      if (r.minQ !== undefined) parts.push(gte(listings.priceUnitQ, r.minQ));
      if (r.maxQ !== undefined) parts.push(lte(listings.priceUnitQ, r.maxQ));
      return and(...parts)!;
    });
    where.push(isNotNull(listings.priceUnitQ), or(...ranges)!);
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

  for (const term of spec.textTerms) where.push(termCondition(term));
  return where;
}

/** Price per sot or kq, so listings priced per hectare or ton sort among them by their real price. */
const comparableUnitPrice = sql`${listings.priceUnitQ}::numeric / (case ${listings.unit} when 'ha' then ${sql.raw(String(LARGE_UNITS.ha.size))} when 'ton' then ${sql.raw(String(LARGE_UNITS.ton.size))} else 1 end)`;

/** Default order keeps paid VIP listings on top, then the most recently bumped. */
export function orderForSort(sort: SearchSort): SQL[] {
  switch (sort) {
    case 'price_asc':
      return [sql`${listings.priceTotalQ} asc nulls last`, sql`${listings.id} desc`];
    case 'price_desc':
      return [sql`${listings.priceTotalQ} desc nulls last`, sql`${listings.id} desc`];
    case 'unit_price_asc':
      return [sql`${comparableUnitPrice} asc nulls last`, sql`${listings.id} desc`];
    case 'newest':
      return [sql`${isVip} desc`, sql`${listings.bumpedAt} desc`, sql`${listings.id} desc`];
  }
}
