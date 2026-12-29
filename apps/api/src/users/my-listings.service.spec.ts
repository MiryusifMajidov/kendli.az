import { describe, expect, it, vi } from 'vitest';
import { Events } from '../common/events.js';
import type { ModerationMode } from '../config/env.js';
import { PUBLIC_BASE, fakeDb } from '../testing/fake-db.js';
import { MyListingsService } from './my-listings.service.js';

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id, category: 'service', dealType: 'sale', title: 'Şum xidməti', status: 'rejected',
  priceTotalQ: null, priceUnitQ: null, unit: 'ha', priceMode: 'negotiable', quantity: null, village: null,
  districtId: 1, viewsCount: 0, vipUntil: null, createdAt: new Date('2026-12-01T00:00:00Z'),
  updatedAt: new Date('2026-12-02T00:00:00Z'), rejectionReason: 'Şəkil uyğun deyil', photoKey: 'listings/l1/p1',
  ...extra,
});

const service = (results: unknown[], mode: ModerationMode = 'post') => {
  const fake = fakeDb(results);
  const config = { get: (key: string) => (key === 'MODERATION_MODE' ? mode : PUBLIC_BASE) } as never;
  const emit = vi.fn();
  return { fake, emit, svc: new MyListingsService(fake.db, { emit } as never, config) };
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

  it("PATCH title in 'post' mode keeps the listing live", async () => {
    const current = { status: 'active', title: 'Torpaq', description: '', priceTotalQ: 5_000, category: 'land' };
    const { fake, svc, emit } = service([[{ id: 'u1' }], [current], [], [row('l1', { status: 'active' })]], 'post');
    await svc.edit('u1', 'l1', { title: 'Torpaq sahəsi' });
    const set = fake.calls.find((c) => c.method === 'set')?.args[0];
    expect(set).toMatchObject({ title: 'Torpaq sahəsi' });
    expect(set).not.toHaveProperty('status');
    // The new text goes through the automatic checks again (flags for moderators).
    expect(emit).toHaveBeenCalledWith(Events.ListingTextEdited, { listingId: 'l1', userId: 'u1' });
  });

  it("PATCH price only in 'post' mode re-runs the checks, which include the price limits", async () => {
    const current = { status: 'active', title: 'Torpaq', description: '', priceTotalQ: 5_000, category: 'land' };
    const { svc, emit } = service([[{ id: 'u1' }], [current], [], [row('l1', { status: 'active' })]], 'post');
    await svc.edit('u1', 'l1', { priceMode: 'total', amountQ: 10_000, quantity: 10 });
    expect(emit).toHaveBeenCalledWith(Events.ListingTextEdited, { listingId: 'l1', userId: 'u1' });
  });

  it("PATCH title in 'pre' mode sends the listing back to pending", async () => {
    const current = { status: 'active', title: 'Torpaq', description: '', priceTotalQ: 5_000, category: 'land' };
    const { fake, svc, emit } = service([[{ id: 'u1' }], [current], [], [row('l1', { status: 'pending' })]], 'pre');
    await svc.edit('u1', 'l1', { title: 'Torpaq sahəsi' });
    expect(emit).not.toHaveBeenCalledWith(Events.ListingTextEdited, expect.anything());
    expect(fake.calls.find((c) => c.method === 'set')?.args[0]).toMatchObject({ title: 'Torpaq sahəsi', status: 'pending' });
  });

  const plot: [number, number][] = [[48.6, 40.6], [48.6005, 40.6], [48.6005, 40.6004], [48.6, 40.6004]];

  it('PATCH boundary on a land listing stores it and fills a missing pin from its centroid', async () => {
    const current = { status: 'active', title: 'Torpaq', description: '', priceTotalQ: 5_000, category: 'land' };
    const { fake, svc } = service([
      [{ id: 'u1' }], { rows: [{ valid: true, lng: 48.60025, lat: 40.6002 }] }, [current], [], [], [row('l1', { status: 'active' })],
    ]);
    await svc.edit('u1', 'l1', { boundary: plot });
    const sets = fake.calls.filter((c) => c.method === 'set').map((c) => c.args[0] as Record<string, unknown>);
    expect(sets[0]).toHaveProperty('location');
    expect(sets[1]).toHaveProperty('boundary');
    expect(sets[1].boundary).not.toBeNull();
  });

  it('PATCH boundary alone sends a rejected listing back to moderation', async () => {
    const current = { status: 'rejected', title: 'Torpaq', description: '', priceTotalQ: 5_000, category: 'land' };
    const { fake, svc } = service([[{ id: 'u1' }], [current], [], [], [row('l1', { status: 'pending' })]]);
    await svc.edit('u1', 'l1', { boundary: null });
    expect(fake.calls.find((c) => c.method === 'set')?.args[0]).toMatchObject({ status: 'pending' });
  });

  it('PATCH refuses a deal type the stored unit does not fit', async () => {
    const current = { status: 'active', title: 'Traktor', description: '', priceTotalQ: 5_000, category: 'machinery', unit: 'eded', dealType: 'sale' };
    const { svc } = service([[{ id: 'u1' }], [current]]);
    await expect(svc.edit('u1', 'l1', { dealType: 'rent' })).rejects.toMatchObject({
      status: 422, response: { code: 'deal_type_unit_mismatch' },
    });
  });

  it('PATCH boundary null removes the outline', async () => {
    const current = { status: 'active', title: 'Torpaq', description: '', priceTotalQ: 5_000, category: 'land' };
    const { fake, svc } = service([[{ id: 'u1' }], [current], [], [], [row('l1', { status: 'active' })]]);
    await svc.edit('u1', 'l1', { boundary: null });
    const sets = fake.calls.filter((c) => c.method === 'set').map((c) => c.args[0] as Record<string, unknown>);
    expect(sets[0]).not.toHaveProperty('location');
    expect(sets[1]).toEqual({ boundary: null });
  });

  it('PATCH boundary on a non-land listing is refused', async () => {
    const current = { status: 'active', title: 'Şum', description: '', priceTotalQ: 5_000, category: 'service' };
    const { svc } = service([[{ id: 'u1' }], { rows: [{ valid: true, lng: 48.6, lat: 40.6 }] }, [current]]);
    await expect(svc.edit('u1', 'l1', { boundary: plot })).rejects.toMatchObject({ response: { code: 'boundary_not_land' } });
  });
});
