import { describe, expect, it } from 'vitest';
import { PUBLIC_BASE, fakeConfig, fakeDb } from '../testing/fake-db.js';
import { MapQuery, SearchQuery } from './search.dto.js';
import { SearchService } from './search.service.js';
import { SearchTermsService } from './search-terms.service.js';

/** Reference data is not needed by these tests; any call to it would fail loudly. */
const terms = {} as SearchTermsService;

const row = {
  id: 'l1', category: 'service', dealType: 'sale', typeId: null, title: 'Şum', lang: 'az',
  priceTotalQ: null, priceUnitQ: null, unit: 'ha', quantity: null, districtId: 3, village: null,
  viewsCount: 4, bumpedAt: new Date('2026-12-01T00:00:00Z'), isVip: false,
  photoKey: 'listings/l1/p1', likesCount: 2, commentsCount: 5,
  seller: { id: 'u1', name: 'Əli', avatarUrl: `${PUBLIC_BASE}/avatars/u1/a.webp`, verifiedLevel: 2 },
};

describe('SearchService.search', () => {
  it('returns seller, lang and engagement counters with each card', async () => {
    const fake = fakeDb([[row, { ...row, id: 'l2', photoKey: null }], [{ total: 2 }]]);
    const service = new SearchService(fake.db, fakeConfig, terms);
    const res = await service.search(SearchQuery.parse({}));

    expect(res.total).toBe(2);
    expect(res.items[0]).toMatchObject({
      lang: 'az',
      likesCount: 2,
      commentsCount: 5,
      seller: { id: 'u1', name: 'Əli', avatarUrl: `${PUBLIC_BASE}/avatars/u1/a.webp`, verifiedLevel: 2 },
      photoUrl: `${PUBLIC_BASE}/listings/l1/p1/400.webp`,
    });
    expect(res.items[0]).not.toHaveProperty('photoKey');
    expect(res.items[1]!.photoUrl).toBeNull();
  });

  it('loads seller and counters in the page query itself (no per-row queries)', async () => {
    const fake = fakeDb([[row], [{ total: 1 }]]);
    await new SearchService(fake.db, fakeConfig, terms).search(SearchQuery.parse({ sort: 'price_asc' }));
    const fields = fake.arg(0, 'select') as Record<string, unknown>;
    expect(Object.keys(fields)).toEqual(expect.arrayContaining(['seller', 'lang', 'likesCount', 'commentsCount']));
    expect(Object.keys(fields.seller as object).sort()).toEqual(['avatarUrl', 'id', 'name', 'verifiedLevel']);
    expect(fake.callsOf(0).some((c) => c.method === 'innerJoin')).toBe(true);
    expect(fake.executed()).toBe(2);
  });
});

describe('SearchService.mapPoints', () => {
  const bbox = '46,39,49,41';
  const point = { id: 'l1', title: 'Traktor', location: { x: 48.6, y: 40.6 }, hasBoundary: false };
  const whereSql = async (fake: ReturnType<typeof fakeDb>, n: number) => {
    const { PgDialect } = await import('drizzle-orm/pg-core');
    return new PgDialect().sqlToQuery(fake.arg(n, 'where') as never);
  };

  it('applies the search filters inside the visible area', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const mock = drizzle.mock();
    const fake = fakeDb([[point]]);
    // Only the visibility subquery is built from this handle, so a real builder can stand in for it.
    const db = Object.assign(Object.create(mock), { select: (f: Record<string, unknown>) => ('one' in f ? mock.select(f as never) : (fake.db as typeof mock).select(f as never)) });
    const query = MapQuery.parse({ bbox, dealType: 'rent', districtId: '5', priceMax: '1000' });
    await expect(new SearchService(db as never, fakeConfig, terms).mapPoints(query)).resolves.toEqual([
      { id: 'l1', title: 'Traktor', hasBoundary: false, lat: 40.6, lng: 48.6 },
    ]);
    const { sql, params } = await whereSql(fake, 0);
    expect(sql).toContain('"listings"."deal_type" =');
    expect(sql).toContain('"listings"."district_id" =');
    expect(sql).toContain('"listings"."price_total_q" <=');
    expect(sql).toContain('ST_MakeEnvelope');
    expect(params).toEqual(expect.arrayContaining(['active', 'rent', 5, 100_000, 46, 39, 49, 41]));
  });

  it('checks ranges like the search and still needs a bbox', () => {
    expect(MapQuery.safeParse({ bbox, priceMin: '10', priceMax: '5' }).success).toBe(false);
    expect(MapQuery.safeParse({ dealType: 'rent' }).success).toBe(false);
  });
});

describe('price sorts with negotiable (null) prices', () => {
  it('put listings without a price last in every price sort', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { listings } = await import('../database/schema/index.js');
    const { orderForSort } = await import('./search-sql.js');
    const db = drizzle.mock();
    for (const sort of ['price_asc', 'price_desc', 'unit_price_asc'] as const) {
      const { sql } = db.select({ id: listings.id }).from(listings).orderBy(...orderForSort(sort)).toSQL();
      expect(sql).toMatch(/order by "listings"\."price_(total|unit)_q".* (asc|desc) nulls last/i);
    }
  });

  it('compares unit prices across hectares and sot, tons and kq', async () => {
    const { PgDialect } = await import('drizzle-orm/pg-core');
    const { orderForSort } = await import('./search-sql.js');
    const { sql } = new PgDialect().sqlToQuery(orderForSort('unit_price_asc')[0]!);
    expect(sql).toContain("when 'ha' then 100 when 'ton' then 1000 else 1 end)");
  });
});

describe('unit price filter', () => {
  it('matches each compatible unit with its own bounds', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { and } = await import('drizzle-orm');
    const { PgDialect } = await import('drizzle-orm/pg-core');
    const { whereForSpec } = await import('./search-sql.js');
    const { buildFilterSpec } = await import('./search.rules.js');
    const spec = buildFilterSpec(SearchQuery.parse({ unit: 'sot', unitPriceMax: '100' }));
    const { sql, params } = new PgDialect().sqlToQuery(and(...whereForSpec(drizzle.mock(), spec))!);
    expect(sql).toMatch(/\("listings"\."unit" = \$\d+ and "listings"\."price_unit_q" <= \$\d+\) or \("listings"\."unit" = /);
    expect(params.slice(-4)).toEqual(['sot', 10_000, 'ha', 1_000_000]);
  });
});
