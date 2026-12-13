import { describe, expect, it } from 'vitest';
import { PUBLIC_BASE, fakeConfig, fakeDb } from '../testing/fake-db.js';
import { ReactionsService } from './reactions.service.js';

const card = (id: string, coverKey: string | null) => ({
  id, category: 'land', dealType: 'sale', title: 'Torpaq', priceTotalQ: 100, priceUnitQ: 1, unit: 'sot',
  quantity: '100', districtId: 1, village: null, status: 'active', viewsCount: 0, isVip: false,
  coverKey, reactedAt: new Date(), cursorAt: '2026-12-01T00:00:00.000000Z',
});

describe('ReactionsService.listMine', () => {
  for (const kind of ['like', 'save'] as const) {
    it(`gives ${kind}d cards a real 400 px image URL`, async () => {
      const fake = fakeDb([[card('l1', 'listings/l1/p1'), card('l2', null)]]);
      const res = await new ReactionsService(fake.db, fakeConfig).listMine(kind, 'u1', { limit: 20 });
      expect(res.items[0]).toMatchObject({
        photoUrl: `${PUBLIC_BASE}/listings/l1/p1/400.webp`,
        coverUrl: `${PUBLIC_BASE}/listings/l1/p1/400.webp`,
      });
      expect(res.items[0]).not.toHaveProperty('coverKey');
      expect(res.items[1]).toMatchObject({ photoUrl: null, coverUrl: null });
    });
  }
});
