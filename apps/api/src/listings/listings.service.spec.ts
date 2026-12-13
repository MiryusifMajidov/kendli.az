import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../testing/fake-db.js';
import { CreateListing } from './listings.dto.js';
import { ListingsService } from './listings.service.js';

const create = async (body: unknown) => {
  const fake = fakeDb([[{ id: 'l1', status: 'pending' }], []]);
  const emit = vi.fn();
  const res = await new ListingsService(fake.db, { emit } as never).create('u1', CreateListing.parse(body));
  return { res, values: fake.calls.find((c) => c.method === 'values')?.args[0] as Record<string, unknown>, emit };
};

describe('ListingsService.create', () => {
  it('stores a negotiable service with null prices and price_mode negotiable', async () => {
    const { res, values, emit } = await create({
      category: 'service', title: 'Biçin xidməti', unit: 'ha', priceMode: 'negotiable', service: {},
    });
    expect(res).toEqual({ id: 'l1', status: 'pending' });
    expect(values).toMatchObject({ priceMode: 'negotiable', priceTotalQ: null, priceUnitQ: null, quantity: null, unit: 'ha' });
    expect(emit).toHaveBeenCalled();
  });

  it('stores the price mode the seller typed', async () => {
    const { values } = await create({
      category: 'land', title: 'Torpaq sahəsi', unit: 'sot', land: {}, priceMode: 'unit', amountQ: 50_000, quantity: 20,
    });
    expect(values).toMatchObject({ priceMode: 'unit', priceTotalQ: 1_000_000, priceUnitQ: 50_000, quantity: '20' });
  });
});
