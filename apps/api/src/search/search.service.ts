import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { correlated } from '../common/correlated.js';
import { landDetails, listings, users } from '../database/schema/index.js';
import { cardPhotoUrl, commentsCount, firstPhotoKey, likesCount } from '../common/listing-cards.js';
import type { Env } from '../config/env.js';
import type { MapQueryInput, SearchQueryInput } from './search.dto.js';
import { buildFilterSpec, parseBbox, type SearchFilterSpec } from './search.rules.js';
import { isVip, orderForSort, relevanceOf, whereForSpec } from './search-sql.js';
import { parseQuery, type ParsedQuery } from './query-parser.js';

/** Additive fields of the search response. */
interface SearchExtras {
  parsed?: ParsedQuery;
}
import { SearchTermsService } from './search-terms.service.js';
import { FUZZY_THRESHOLD, applyCorrections, applyParsedQuery, corrections } from './smart-search.rules.js';

const MAP_POINT_LIMIT = 500;
/** Below this many results on page 1 a spelling correction is tried. */
export const FEW_RESULTS = 3;

@Injectable()
export class SearchService {
  private readonly publicBase: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    config: ConfigService<Env, true>,
    private readonly terms: SearchTermsService,
  ) {
    this.publicBase = config.get('S3_PUBLIC_BASE', { infer: true });
  }

  /**
   * Browse/search. Free text matches each word by its stem, curated synonyms (AZ/RU/colloquial) or
   * pg_trgm typo similarity, ranked exact > synonym > typo before the default order. With few results
   * on page 1 a corrected query is tried (didYouMean / correctedFrom). smart=1 also reads district,
   * category, price cap and area out of the text, without overriding explicit filters.
   */
  async search(q: SearchQueryInput) {
    let input: SearchQueryInput = q;
    const extras: SearchExtras = {};
    if (q.smart && q.q) {
      const { parsed, text } = parseQuery(q.q, await this.terms.districtIndex());
      if (Object.keys(parsed).length) extras.parsed = parsed;
      input = applyParsedQuery(q, parsed, text);
    }

    const result = await this.page(input);
    if (!input.q || q.page !== 1 || result.total >= FEW_RESULTS) return { ...result, ...extras };

    const fixes = corrections(input.q, await this.terms.correctionCandidates(input.q));
    const didYouMean = applyCorrections(q.q!, fixes);
    const correctedText = applyCorrections(input.q, fixes);
    if (!didYouMean || !correctedText) return { ...result, ...extras };
    const corrected = await this.page({ ...input, q: correctedText });
    if (corrected.total > result.total) return { ...corrected, ...extras, didYouMean, correctedFrom: q.q };
    return { ...result, ...extras, didYouMean };
  }

  private async page(q: SearchQueryInput) {
    const spec = buildFilterSpec(q);
    const where = and(...whereForSpec(this.db, spec));
    const byRelevance = spec.textTerms.length > 0 && q.sort === 'newest';
    const order = byRelevance ? [desc(relevanceOf(spec.textTerms)), ...orderForSort(q.sort)] : orderForSort(q.sort);

    const run = async (db: Database) => Promise.all([
      db
        .select({
          id: listings.id,
          category: listings.category,
          dealType: listings.dealType,
          typeId: listings.typeId,
          title: listings.title,
          lang: listings.lang,
          priceTotalQ: listings.priceTotalQ,
          priceUnitQ: listings.priceUnitQ,
          unit: listings.unit,
          quantity: listings.quantity,
          districtId: listings.districtId,
          village: listings.village,
          viewsCount: listings.viewsCount,
          bumpedAt: listings.bumpedAt,
          isVip: sql<boolean>`${isVip}`,
          photoKey: firstPhotoKey,
          likesCount,
          commentsCount,
          // Search only returns listings of live sellers (sellerVisible), so the inner join drops nothing.
          seller: {
            id: users.id,
            name: users.name,
            avatarUrl: users.avatarUrl,
            verifiedLevel: users.verifiedLevel,
          },
        })
        .from(listings)
        .innerJoin(users, eq(users.id, listings.userId))
        .where(where)
        .orderBy(...order)
        .limit(q.limit)
        .offset((q.page - 1) * q.limit),
      db.select({ total: count() }).from(listings).where(where),
    ]);

    const [rows, [{ total }]] = await this.withTypoMatching(spec, run);

    const items = rows.map(({ photoKey, ...card }) => ({
      ...card,
      photoUrl: cardPhotoUrl(this.publicBase, photoKey),
    }));
    return { items, total, page: q.page, limit: q.limit };
  }

  /**
   * Typo matching (<%) needs a lower word-similarity threshold than pg_trgm's default; SET LOCAL keeps it to
   * this transaction. Without fuzzy terms the queries run directly, in parallel.
   */
  private withTypoMatching<T>(spec: SearchFilterSpec, run: (db: Database) => Promise<T>): Promise<T> {
    if (!spec.textTerms.some((t) => t.fuzzy)) return run(this.db);
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('pg_trgm.word_similarity_threshold', ${String(FUZZY_THRESHOLD)}, true)`);
      return run(tx as unknown as Database);
    });
  }

  async mapPoints(q: MapQueryInput) {
    const bbox = parseBbox(q.bbox);
    if (!bbox) throw new BadRequestException({ code: 'bbox_invalid' });
    const envelope = sql`ST_MakeEnvelope(${bbox.minLng}, ${bbox.minLat}, ${bbox.maxLng}, ${bbox.maxLat}, 4326)`;
    let input = q;
    if (q.smart && q.q) {
      const { parsed, text } = parseQuery(q.q, await this.terms.districtIndex());
      input = applyParsedQuery(q, parsed, text);
    }
    const spec = buildFilterSpec(input);

    const rows = await this.withTypoMatching(spec, async (db) => db
      .select({
        id: listings.id,
        title: listings.title,
        priceTotalQ: listings.priceTotalQ,
        priceUnitQ: listings.priceUnitQ,
        unit: listings.unit,
        location: listings.location,
        // Land listings whose seller drew the plot; clients fetch the outline from /listings/:id/full.
        hasBoundary: correlated(sql<boolean>`exists (select 1 from ${landDetails} where ${landDetails.listingId} = ${listings.id} and ${landDetails.boundary} is not null)`),
      })
      .from(listings)
      .where(and(...whereForSpec(this.db, spec), sql`${listings.location} && ${envelope}`))
      .orderBy(desc(isVip), desc(listings.bumpedAt))
      .limit(MAP_POINT_LIMIT));

    return rows.flatMap(({ location, ...point }) =>
      location ? [{ ...point, hasBoundary: point.hasBoundary === true, lat: location.y, lng: location.x }] : [],
    );
  }
}
