import { describe, expect, it } from 'vitest';
import { fakeConfig, fakeDb } from '../testing/fake-db.js';
import { ListingDetailService } from './listing-detail.service.js';

const listingRow = (category: string) => ({
  listing: {
    id: 'l1', userId: 'u1', category, status: 'active', title: 'Torpaq', location: null, otherText: null,
    rejectionReason: null, vipUntil: null, clientId: 'draft-1',
  },
  type: { nameAz: 'Həyətyanı', nameRu: 'Приусадебный', isOther: false },
  seller: { id: 'u1', name: 'Əli', avatarUrl: null, verifiedLevel: 0, memberSince: new Date(), deletedAt: null, blockedAt: null },
});
const landRow = { listingId: 'l1', propertyType: null, landCategory: null, hasWater: true, hasDocument: false, nearRoad: false, hasPower: false, boundary: '0103...' };

describe('ListingDetailService.getFull land boundary', () => {
  it('returns the plot as [lng, lat] points and its measured area in sot', async () => {
    const geoJson = JSON.stringify({ type: 'Polygon', coordinates: [[[48.6, 40.6], [48.6005, 40.6], [48.6005, 40.6004], [48.6, 40.6004], [48.6, 40.6]]] });
    const fake = fakeDb([[listingRow('land')], [landRow], [], [{ geoJson, areaM2: 1978.04 }]]);
    const res = await new ListingDetailService(fake.db, {} as never, fakeConfig, {} as never).getFull('l1', undefined);
    expect(res.details).toMatchObject({
      hasWater: true,
      boundary: [[48.6, 40.6], [48.6005, 40.6], [48.6005, 40.6004], [48.6, 40.6004]],
      boundaryAreaSot: 19.8,
    });
    expect(res.details).not.toHaveProperty('listingId');
  });

  it('never selects the raw polygon column (drizzle can only decode points)', async () => {
    const { boundary: _b, ...landNoBoundary } = landRow;
    const fake = fakeDb([[listingRow('land')], [landNoBoundary], [], [{ geoJson: null, areaM2: null }]]);
    await new ListingDetailService(fake.db, {} as never, fakeConfig, {} as never).getFull('l1', undefined);
    const detailSelect = fake.callsOf(1).find((c) => c.method === 'select');
    expect(detailSelect?.args[0]).toBeDefined();
    expect(Object.keys(detailSelect?.args[0] as object)).not.toContain('boundary');
    expect(Object.keys(detailSelect?.args[0] as object)).toContain('hasWater');
  });

  it('returns null boundary and area when the seller did not draw one', async () => {
    const fake = fakeDb([[listingRow('land')], [{ ...landRow, boundary: null }], [], [{ geoJson: null, areaM2: null }]]);
    const res = await new ListingDetailService(fake.db, {} as never, fakeConfig, {} as never).getFull('l1', undefined);
    expect(res.details).toMatchObject({ boundary: null, boundaryAreaSot: null });
  });

  it('adds no boundary fields to other categories', async () => {
    const fake = fakeDb([[listingRow('service')], [{ listingId: 'l1', ownEquipment: true, priceBasis: 'ha' }], []]);
    const res = await new ListingDetailService(fake.db, {} as never, fakeConfig, {} as never).getFull('l1', undefined);
    expect(res.details).toEqual({ ownEquipment: true, priceBasis: 'ha' });
    expect(res.listing).not.toHaveProperty('clientId');
  });
});
