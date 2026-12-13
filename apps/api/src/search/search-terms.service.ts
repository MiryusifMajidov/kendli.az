import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { districts, listingTypes } from '../database/schema/index.js';
import { buildDistrictIndex, type DistrictIndex } from './query-parser.js';
import { normalizeText, rawTokens } from './search.normalize.js';
import { DID_YOU_MEAN_THRESHOLD, type TermCandidate } from './smart-search.rules.js';
import { dictionaryTerms, type ListingCategory } from './synonyms.js';

export interface TypeName {
  id: number;
  category: ListingCategory;
  nameAz: string;
  nameRu: string;
}

const TYPES_TTL_MS = 5 * 60_000;
/** Title words are read from the most recently bumped active listings only, to bound the work. */
const TITLE_SAMPLE = 5_000;
export const POPULAR_MIN_COUNT = 3;

/** Reference data for smart search: district names, listing types and did-you-mean vocabulary. */
@Injectable()
export class SearchTermsService {
  private districtIndexPromise: Promise<DistrictIndex> | null = null;
  private typesCache: { at: number; value: Promise<TypeName[]> } | null = null;

  constructor(@Inject(DB) private readonly db: Database) {}

  /** Districts are a fixed seed (ids never change), so they are read once per process. */
  districtIndex(): Promise<DistrictIndex> {
    this.districtIndexPromise ??= this.db
      .select({ id: districts.id, nameAz: districts.nameAz, nameRu: districts.nameRu, kind: districts.kind })
      .from(districts)
      .then(buildDistrictIndex)
      .catch((e: unknown) => {
        this.districtIndexPromise = null;
        throw e;
      });
    return this.districtIndexPromise;
  }

  /** Active, selectable listing types (not the "Digər" catch-alls); moderators may add types, hence the TTL. */
  types(): Promise<TypeName[]> {
    const now = Date.now();
    if (!this.typesCache || now - this.typesCache.at > TYPES_TTL_MS) {
      const value = this.db
        .select({ id: listingTypes.id, category: listingTypes.category, nameAz: listingTypes.nameAz, nameRu: listingTypes.nameRu })
        .from(listingTypes)
        .where(and(eq(listingTypes.isActive, true), eq(listingTypes.isOther, false)))
        .orderBy(asc(listingTypes.sort), asc(listingTypes.id))
        .then((rows) => rows);
      // The builder is converted to one promise above, so attaching a handler does not re-run the query.
      value.catch(() => {
        this.typesCache = null;
      });
      this.typesCache = { at: now, value };
    }
    return this.typesCache.value;
  }

  /**
   * Known words close to the query words: listing title words and popular queries from the database
   * (trigram similarity in SQL, one query), plus listing type names and the synonym dictionary.
   */
  async correctionCandidates(text: string): Promise<TermCandidate[]> {
    const words = [...new Set(rawTokens(text).map(normalizeText).filter((w) => w.length >= 3 && !/^\d+$/.test(w)))];
    if (!words.length) return [];
    const wordList = sql.join(words.map((w) => sql`${w}`), sql`, `);
    const { rows } = await this.db.execute<{ display: string; norm: string; weight: number }>(sql`
      with q(w) as (select unnest(array[${wordList}]::text[])),
      recent as (
        select title from listings where status = 'active' order by bumped_at desc limit ${TITLE_SAMPLE}
      ),
      title_words as (
        select distinct word from (
          select regexp_split_to_table(lower(title), '[[:space:][:punct:][:digit:]]+') as word from recent
        ) x where length(word) >= 3
      ),
      cand as (
        select word as display, az_search(word) as norm, 0 as weight from title_words
        union all
        select display, q_folded, count from search_queries
        where count >= ${POPULAR_MIN_COUNT} and results_count > 0 and q_folded not like '% %'
      )
      select distinct on (cand.norm) cand.display, cand.norm, cand.weight
      from cand join q on cand.norm = q.w or similarity(cand.norm, q.w) >= ${DID_YOU_MEAN_THRESHOLD}
      order by cand.norm, cand.weight desc
      limit 200
    `);
    const types = await this.types();
    return [
      ...dictionaryTerms(),
      ...types.flatMap((t) => [
        { norm: normalizeText(t.nameAz), display: t.nameAz },
        { norm: normalizeText(t.nameRu), display: t.nameRu },
      ]),
      ...rows.map((r) => ({ norm: r.norm, display: r.display, weight: Number(r.weight) })),
    ];
  }
}
