import { describe, expect, it, vi } from 'vitest';
import { and, desc } from 'drizzle-orm';
import { fakeConfig, fakeDb } from '../testing/fake-db.js';
import { buildDistrictIndex } from './query-parser.js';
import { SearchQuery } from './search.dto.js';
import { buildFilterSpec } from './search.rules.js';
import { SearchService } from './search.service.js';
import { relevanceOf, whereForSpec } from './search-sql.js';
import { SearchLogService, dedupeKey } from './search-log.service.js';
import type { SearchTermsService } from './search-terms.service.js';
import { SuggestService } from './suggest.service.js';
import { dictionaryTerms } from './synonyms.js';

const DISTRICTS = [
  { id: 7, nameAz: 'Şəki şəhəri', nameRu: 'г. Шеки', kind: 'city' as const },
  { id: 56, nameAz: 'Şəki', nameRu: 'Шеки', kind: 'rayon' as const },
  { id: 46, nameAz: 'Quba', nameRu: 'Губа', kind: 'rayon' as const },
];
const TYPES = [
  { id: 6, category: 'machinery' as const, nameAz: 'Traktor', nameRu: 'Трактор' },
  { id: 13, category: 'market' as const, nameAz: 'İnək', nameRu: 'Корова' },
];

function termsStub(extra: { norm: string; display: string }[] = []) {
  return {
    districtIndex: vi.fn(async () => buildDistrictIndex(DISTRICTS)),
    types: vi.fn(async () => TYPES),
    correctionCandidates: vi.fn(async () => [...dictionaryTerms(), ...extra]),
  };
}

const card = { id: 'l1', title: 'Pomidor satılır', photoKey: null, seller: { id: 'u1' } };

describe('smart text matching SQL', () => {
  it('matches stems, synonyms and typos on the indexed search document, and ranks them', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { listings } = await import('../database/schema/index.js');
    const db = drizzle.mock();
    const spec = buildFilterSpec(SearchQuery.parse({ q: 'Картошка' }));
    const { sql, params } = db
      .select({ id: listings.id })
      .from(listings)
      .where(and(...whereForSpec(db as never, spec)))
      .orderBy(desc(relevanceOf(spec.textTerms)))
      .toSQL();
    const doc = 'listing_search_doc("listings"."title", "listings"."description", "listings"."other_text")';
    expect(sql).toContain(`${doc} ~ $`);
    expect(sql).toMatch(/\$\d+ <% listing_search_doc/);
    expect(sql).toMatch(/case when .* then 3 when .* then 2 when .* then 1 else 0 end/);
    expect(params).toEqual(expect.arrayContaining(['\\mkartosk', '\\mkartof', 'kartosk']));
  });
});

describe('SearchService smart search', () => {
  it('lowers the typo threshold in a transaction and corrects a misspelt query with few results', async () => {
    const fake = fakeDb([{ rows: [] }, [], [{ total: 0 }], { rows: [] }, [card], [{ total: 1 }]]);
    const terms = termsStub();
    const service = new SearchService(fake.db, fakeConfig, terms as unknown as SearchTermsService);
    const res = await service.search(SearchQuery.parse({ q: 'pamidor' }));

    expect(res).toMatchObject({ total: 1, didYouMean: 'pomidor', correctedFrom: 'pamidor' });
    expect(res.items).toHaveLength(1);
    expect(fake.callsOf(0)[0]!.method).toBe('execute');
    expect(fake.executed()).toBe(6);
    expect(terms.correctionCandidates).toHaveBeenCalledWith('pamidor');
  });

  it('keeps the original results and only suggests when the correction finds nothing more', async () => {
    const fake = fakeDb([{ rows: [] }, [card], [{ total: 1 }], { rows: [] }, [], [{ total: 0 }]]);
    const service = new SearchService(fake.db, fakeConfig, termsStub() as unknown as SearchTermsService);
    const res = await service.search(SearchQuery.parse({ q: 'pamidor' }));
    expect(res).toMatchObject({ total: 1, didYouMean: 'pomidor' });
    expect(res).not.toHaveProperty('correctedFrom');
  });

  it('does not look for corrections with enough results or past page 1', async () => {
    const terms = termsStub();
    const many = fakeDb([{ rows: [] }, [card], [{ total: 3 }]]);
    await new SearchService(many.db, fakeConfig, terms as unknown as SearchTermsService).search(SearchQuery.parse({ q: 'pamidor' }));
    const page2 = fakeDb([{ rows: [] }, [], [{ total: 0 }]]);
    await new SearchService(page2.db, fakeConfig, terms as unknown as SearchTermsService).search(
      SearchQuery.parse({ q: 'pamidor', page: '2' }),
    );
    expect(terms.correctionCandidates).not.toHaveBeenCalled();
  });

  it('with smart=1 turns district, area, category and price cap into filters and returns them', async () => {
    const fake = fakeDb([[card], [{ total: 4 }]]);
    const service = new SearchService(fake.db, fakeConfig, termsStub() as unknown as SearchTermsService);
    const res = await service.search(SearchQuery.parse({ q: 'Şəkidə 10 sot torpaq 20 minə qədər', smart: '1' }));
    expect(res.parsed).toEqual({ districtId: 56, category: 'land', areaSot: 10, priceMaxQ: 2_000_000 });
    // Nothing is left as text: no typo transaction, no correction.
    expect(fake.executed()).toBe(2);
  });

  it('without smart the same words stay plain text', async () => {
    const fake = fakeDb([{ rows: [] }, [card], [{ total: 5 }]]);
    const service = new SearchService(fake.db, fakeConfig, termsStub() as unknown as SearchTermsService);
    const res = await service.search(SearchQuery.parse({ q: 'Şəkidə torpaq' }));
    expect(res).not.toHaveProperty('parsed');
  });
});

function fakeRedis(store = new Map<string, string>()) {
  return {
    store,
    get: vi.fn(async (k: string) => store.get(k) ?? null),
    set: vi.fn(async (k: string, v: string, ...args: unknown[]) => {
      if (args.includes('NX') && store.has(k)) return null;
      store.set(k, v);
      return 'OK';
    }),
  };
}

describe('SuggestService', () => {
  it('mixes types, popular searches and listing titles, prefix first, and caches for 60 s', async () => {
    const fake = fakeDb([
      { rows: [] },
      [{ text: 'Satılır traktor MTZ', category: 'machinery', score: 0.5 }, { text: 'Trailer', category: 'machinery', score: 0.4 }],
      [{ text: 'traktor Quba', score: 0.5, weight: 7 }],
    ]);
    const redis = fakeRedis();
    const service = new SuggestService(fake.db, redis as never, termsStub() as unknown as SearchTermsService);
    const res = await service.suggest('Trak', 'az');

    expect(res.suggestions).toEqual([
      { text: 'Traktor', kind: 'type', category: 'machinery', typeId: 6 },
      { text: 'traktor Quba', kind: 'popular' },
      { text: 'Satılır traktor MTZ', kind: 'listing', category: 'machinery' },
      { text: 'Trailer', kind: 'listing', category: 'machinery' },
    ]);
    expect(res).not.toHaveProperty('didYouMean');
    expect(redis.set).toHaveBeenCalledWith('sg:az:trak', JSON.stringify(res), 'EX', 60);

    const again = await service.suggest('  TRAK ', 'az');
    expect(again).toEqual(res);
    expect(fake.executed()).toBe(3);
    // Fuzzy branches use the indexable trigram operators under lowered, transaction-local thresholds.
    expect(fake.callsOf(0)[0]!.method).toBe('execute');
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const dialect = (drizzle.mock() as unknown as { dialect: { sqlToQuery(s: unknown): { sql: string } } }).dialect;
    expect(dialect.sqlToQuery(fake.arg(0, 'execute')).sql).toContain("set_config('pg_trgm.similarity_threshold'");
  });

  it('shows Russian type names for lang=ru and matches Cyrillic input', async () => {
    const fake = fakeDb([{ rows: [] }, [], []]);
    const service = new SuggestService(fake.db, fakeRedis() as never, termsStub() as unknown as SearchTermsService);
    const res = await service.suggest('трак', 'ru');
    expect(res.suggestions[0]).toEqual({ text: 'Трактор', kind: 'type', category: 'machinery', typeId: 6 });
  });

  it('offers did-you-mean when nothing starts with the text, and returns parsed filters', async () => {
    const fake = fakeDb([{ rows: [] }, [], []]);
    const service = new SuggestService(fake.db, fakeRedis() as never, termsStub() as unknown as SearchTermsService);
    const res = await service.suggest('Qubada pamidor 20 min', 'az');
    expect(res.didYouMean).toBe('Qubada pomidor 20 min');
    expect(res.parsed).toEqual({ districtId: 46, priceMaxQ: 2_000_000 });
  });

  it('returns nothing for blank input without touching the database', async () => {
    const fake = fakeDb([]);
    const service = new SuggestService(fake.db, fakeRedis() as never, termsStub() as unknown as SearchTermsService);
    expect(await service.suggest('  ., ', 'az')).toEqual({ suggestions: [] });
    expect(fake.executed()).toBe(0);
  });
});

describe('SearchLogService', () => {
  const NOW = new Date('2026-12-14T10:15:00Z');

  it('stores the normalised query once per address per hour, without the address', async () => {
    const fake = fakeDb([[], []]);
    const redis = fakeRedis();
    const log = new SearchLogService(fake.db, redis as never, fakeConfig);

    expect(await log.record('  Kartof   Quba ', '1.2.3.4', 5, NOW)).toBe(true);
    expect(await log.record('kartof quba', '1.2.3.4', 5, NOW)).toBe(false);
    expect(await log.record('kartof quba', '5.6.7.8', 5, NOW)).toBe(true);

    expect(fake.arg(0, 'values')).toEqual({ qFolded: 'kartof quba', display: 'Kartof Quba', count: 1, resultsCount: 5, lastSeen: NOW });
    expect(fake.callsOf(0).some((c) => c.method === 'onConflictDoUpdate')).toBe(true);
    const written = JSON.stringify(fake.calls.filter((c) => c.method === 'values').map((c) => c.args));
    expect(written).not.toContain('1.2.3.4');
    for (const key of redis.store.keys()) expect(key).not.toContain('1.2.3.4');
  });

  it.each(['a', '050 555 12 34', 'https://x.az', 'предоплата', 'x'.repeat(61)])('ignores %s', async (q) => {
    const fake = fakeDb([]);
    const redis = fakeRedis();
    expect(await new SearchLogService(fake.db, redis as never, fakeConfig).record(q, '1.2.3.4', 3, NOW)).toBe(false);
    expect(redis.set).not.toHaveBeenCalled();
    expect(fake.executed()).toBe(0);
  });

  it('never throws when Redis or the database fails', async () => {
    const redis = { set: vi.fn(async () => { throw new Error('down'); }) };
    expect(await new SearchLogService(fakeDb([]).db, redis as never, fakeConfig).record('traktor', 'ip', 1, NOW)).toBe(false);
  });

  it('dedupe keys change every hour and hide the address', () => {
    const a = dedupeKey('s', '1.2.3.4', 'traktor', NOW);
    expect(a).toBe(dedupeKey('s', '1.2.3.4', 'traktor', new Date('2026-12-14T10:59:59Z')));
    expect(a).not.toBe(dedupeKey('s', '1.2.3.4', 'traktor', new Date('2026-12-14T11:00:00Z')));
    expect(a).toMatch(/^sq:[0-9a-f]{64}$/);
  });
});
