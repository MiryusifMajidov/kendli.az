import { describe, expect, it } from 'vitest';
import { fakeDb } from '../testing/fake-db.js';
import { GeoService } from './geo.service.js';

const sortsOf = async (query: string) => {
  const fake = fakeDb([[{ id: 1 }], [{ id: 5, nameAz: 'Bayan', nameRu: null }]]);
  const svc = new GeoService(fake.db, {} as never);
  await expect(svc.searchVillages(1, query, 'az')).resolves.toEqual([{ id: 5, name: 'Bayan' }]);
  return fake.callsOf(1).find((c) => c.method === 'orderBy')?.args;
};

describe('GeoService.searchVillages', () => {
  // Postgres rejects `order by true` ("non-integer constant in ORDER BY"), which broke the unfiltered list.
  it('sorts by name alone when there is no query', async () => {
    expect(await sortsOf('')).toHaveLength(1);
  });

  it('puts names starting with the query first', async () => {
    expect(await sortsOf('ba')).toHaveLength(2);
  });
});
