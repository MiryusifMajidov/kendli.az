import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, gt, gte, or, sql, type SQL } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { listings, searchQueries } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import { parseQuery, type ParsedQuery } from './query-parser.js';
import { normalizeQuery, normalizeText, trigramSimilarity } from './search.normalize.js';
import { sellerVisible } from './search-sql.js';
import { POPULAR_MIN_COUNT, SearchTermsService } from './search-terms.service.js';
import {
  DID_YOU_MEAN_THRESHOLD, FUZZY_THRESHOLD, applyCorrections, corrections, isPrefixMatch, mergeSuggestions,
  type Suggestion, type SuggestionCandidate,
} from './smart-search.rules.js';

export interface SuggestResponse {
  suggestions: Suggestion[];
  didYouMean?: string;
  parsed?: ParsedQuery;
}

export const SUGGEST_CACHE_TTL_S = 60;
const SQL_CANDIDATES = 24;
const MIN_FUZZY_LENGTH = 3;

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (ch) => `\\${ch}`);

/** Type-ahead for the search box: listing types, live listing titles and popular searches. */
@Injectable()
export class SuggestService {
  private readonly logger = new Logger(SuggestService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly terms: SearchTermsService,
  ) {}

  async suggest(q: string, lang: 'az' | 'ru'): Promise<SuggestResponse> {
    const typed = q.trim().replace(/\s+/g, ' ').slice(0, 60);
    const qNorm = normalizeQuery(typed);
    if (!qNorm) return { suggestions: [] };

    const key = `sg:${lang}:${qNorm}`;
    const cached = await this.redis.get(key).catch(() => null);
    if (cached) return JSON.parse(cached) as SuggestResponse;

    const result = await this.compute(typed, qNorm, lang);
    await this.redis.set(key, JSON.stringify(result), 'EX', SUGGEST_CACHE_TTL_S).catch((e: Error) => {
      this.logger.warn(`suggest cache write failed: ${e.message}`);
    });
    return result;
  }

  private async compute(typed: string, qNorm: string, lang: 'az' | 'ru'): Promise<SuggestResponse> {
    const [types, districtIndex, [titleRows, popularRows]] = await Promise.all([
      this.terms.types(),
      this.terms.districtIndex(),
      this.dbCandidates(qNorm),
    ]);

    // Types match on the last word being typed ("Şəkidə trak" → Traktor).
    const last = qNorm.split(' ').at(-1)!;
    const typeCandidates: SuggestionCandidate[] = types.flatMap((t) => {
      const names = [normalizeText(t.nameAz), normalizeText(t.nameRu)];
      const prefix = names.some((n) => isPrefixMatch(n, last));
      const score = Math.max(...names.map((n) => trigramSimilarity(n, last)));
      if (!prefix && (last.length < MIN_FUZZY_LENGTH || score < FUZZY_THRESHOLD)) return [];
      return [{ text: lang === 'ru' ? t.nameRu : t.nameAz, kind: 'type', category: t.category, typeId: t.id, score: prefix ? 1 : score }];
    });

    const candidates: SuggestionCandidate[] = [
      ...typeCandidates,
      ...popularRows.map((r) => ({ text: r.text, kind: 'popular' as const, score: Number(r.score), weight: r.weight })),
      ...titleRows.map((r) => ({ text: r.text, kind: 'listing' as const, category: r.category, score: Number(r.score) })),
    ];
    const suggestions = mergeSuggestions(candidates, qNorm);
    const result: SuggestResponse = { suggestions };

    const { parsed, text } = parseQuery(typed, districtIndex);
    if (Object.keys(parsed).length) result.parsed = parsed;

    const anyPrefix = suggestions.some((s) => isPrefixMatch(s.text, qNorm));
    if (!anyPrefix && normalizeQuery(text).length >= MIN_FUZZY_LENGTH) {
      const fixes = corrections(text, await this.terms.correctionCandidates(text));
      const fixed = applyCorrections(typed, fixes);
      if (fixed) result.didYouMean = fixed;
    }
    return result;
  }

  /**
   * Title and popular-query candidates in one transaction whose pg_trgm thresholds are lowered to the
   * typo threshold, so the fuzzy branches use the indexable operators (<% and %) and their GIN indexes
   * instead of scanning every row with word_similarity()/similarity().
   */
  private dbCandidates(qNorm: string) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('pg_trgm.word_similarity_threshold', ${String(FUZZY_THRESHOLD)}, true),
        set_config('pg_trgm.similarity_threshold', ${String(DID_YOU_MEAN_THRESHOLD)}, true)`);
      const db = tx as unknown as Database;
      return Promise.all([this.titleCandidates(db, qNorm), this.popularCandidates(db, qNorm)]);
    });
  }

  /** Active listing titles starting with (a word starting with) the query, else similar enough to it. */
  private titleCandidates(db: Database, qNorm: string) {
    const title = sql`az_search(${listings.title})`;
    const prefix = or(sql`${title} like ${`${likeEscape(qNorm)}%`}`, sql`${title} like ${`% ${likeEscape(qNorm)}%`}`)!;
    const similarity = sql<number>`word_similarity(${qNorm}, ${title})`;
    const match: SQL =
      qNorm.length >= MIN_FUZZY_LENGTH ? or(prefix, sql`${qNorm} <% ${title}`)! : prefix;
    return db
      .select({ text: listings.title, category: listings.category, score: similarity })
      .from(listings)
      .where(and(eq(listings.status, 'active'), sellerVisible(this.db), match))
      .orderBy(desc(sql`${prefix}`), desc(similarity), desc(listings.bumpedAt))
      .limit(SQL_CANDIDATES);
  }

  /** Searches other people ran often (and that found something); never anything personal. */
  private popularCandidates(db: Database, qNorm: string) {
    const col = searchQueries.qFolded;
    const prefix = or(sql`${col} like ${`${likeEscape(qNorm)}%`}`, sql`${col} like ${`% ${likeEscape(qNorm)}%`}`)!;
    const similarity = sql<number>`similarity(${col}, ${qNorm})`;
    const match: SQL =
      qNorm.length >= MIN_FUZZY_LENGTH ? or(prefix, sql`${col} % ${qNorm}`)! : prefix;
    return db
      .select({ text: searchQueries.display, score: similarity, weight: searchQueries.count })
      .from(searchQueries)
      .where(and(gte(searchQueries.count, POPULAR_MIN_COUNT), gt(searchQueries.resultsCount, 0), match))
      .orderBy(desc(sql`${prefix}`), desc(searchQueries.count))
      .limit(SQL_CANDIDATES);
  }
}
