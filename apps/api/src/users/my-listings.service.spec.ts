import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_BASE, fakeConfig, fakeDb } from '../testing/fake-db.js';
import { MyListingsService } from './my-listings.service.js';

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id, category: 'service', dealType: 'sale', title: 'Şum xidməti', status: 'rejected',
  priceTotalQ: null, priceUnitQ: null, unit: 'ha', priceMode: 'negotiable', quantity: null, village: null,
  districtId: 1, viewsCount: 0, vipUntil: null, createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-02T00:00:00Z'), rejectionReason: 'Şəkil uyğun deyil', photoKey: 'listings/l1/p1',
  ...extra,
});

const service = (results: unknown[][]) => {
  const fake = fakeDb(results);
  return { fake, svc: new MyListingsService(fake.db, { emit: vi.fn() } as never, fakeConfig) };
};

describe('MyListingsService', () => {
  it('GET /me/listings: adds photoUrl, rejectionReason and priceMode', async () => {
    const { svc } = service([[row('l1'), row('l2', { photoKey: null, rejectionReason: null, priceMode: 'total' })]]);
    const res = await svc.listMine('u1', { limit: 20 });
    expect(res.items[0]).toMatchObject({
      photoUrl: `${PUBLIC_BASE}/listings/l1/p1/400.webp`,
      rejectionReason: 'Şəkil uyğun deyil',
      priceMode: 'negotiable',
    });
    expect(res.items[0]).not.toHaveProperty('photoKey');
    expect(res.items[1]).toMatchObject({ photoUrl: null, rejectionReason: null, priceMode: 'total' });
  });

  it('GET /users/:id/listings: adds photoUrl but keeps owner-only fields out', async () => {
    const { svc } = service([[{ id: 'u1' }], [row('l1', { status: 'active', rejectionReason: null })]]);
    const res = await svc.listPublic('u1', { limit: 20 });
    expect(res.items[0]).toMatchObject({ photoUrl: `${PUBLIC_BASE}/listings/l1/p1/400.webp`, isVip: false });
    for (const hidden of ['rejectionReason', 'priceMode', 'status', 'photoKey']) expect(res.items[0]).not.toHaveProperty(hidden);
  });

  it('PATCH to a negotiable price clears both amounts on a service listing', async () => {
    const current = { status: 'active', title: 'Şum', description: '', priceTotalQ: 5_000, category: 'service' };
    const { fake, svc } = service([[{ id: 'u1' }], [current], [], [row('l1', { status: 'active' })]]);
    await svc.edit('u1', 'l1', { priceMode: 'negotiable' });
    const update = fake.calls.find((c) => c.method === 'set')?.args[0];
    expect(update).toMatchObject({ priceMode: 'negotiable', priceTotalQ: null, priceUnitQ: null });
  });

  it('PATCH with a total price records the price mode', async () => {
    const current = { status: 'active', title: 'Torpaq', description: '', priceTotalQ: 5_000, category: 'land' };
    const { fake, svc } = service([[{ id: 'u1' }], [current], [], [row('l1', { status: 'active' })]]);
    await svc.edit('u1', 'l1', { priceMode: 'total', amountQ: 10_000, quantity: 10 });
    expect(fake.calls.find((c) => c.method === 'set')?.args[0]).toMatchObject({
      priceMode: 'total', priceTotalQ: 10_000, priceUnitQ: 1_000,
    });
  });
});
