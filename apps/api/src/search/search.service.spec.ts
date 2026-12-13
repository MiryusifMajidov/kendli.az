import { describe, expect, it } from 'vitest';
import { PUBLIC_BASE, fakeConfig, fakeDb } from '../testing/fake-db.js';
import { SearchQuery } from './search.dto.js';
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

describe('price sorts with negotiable (null) prices', () => {
  it('put listings without a price last in every price sort', async () => {
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { listings } = await import('../database/schema/index.js');
    const { orderForSort } = await import('./search-sql.js');
    const db = drizzle.mock();
    for (const sort of ['price_asc', 'price_desc', 'unit_price_asc'] as const) {
      const { sql } = db.select({ id: listings.id }).from(listings).orderBy(...orderForSort(sort)).toSQL();
      expect(sql).toMatch(/order by "listings"\."price_(total|unit)_q" (asc|desc) nulls last/i);
    }
  });
});
