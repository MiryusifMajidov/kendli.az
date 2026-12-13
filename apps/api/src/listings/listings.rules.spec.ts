import { describe, expect, it } from 'vitest';
import { CreateListing, MAX_PRICE_Q } from './listings.dto.js';
import { priceColumns } from './listings.rules.js';

const service = {
  category: 'service',
  title: 'Traktorla şum',
  unit: 'ha',
  service: { ownEquipment: true },
};

describe('CreateListing: negotiable service price', () => {
  it('accepts a service with priceMode negotiable and no amount or quantity', () => {
    const parsed = CreateListing.parse({ ...service, priceMode: 'negotiable' });
    expect(parsed).toMatchObject({ category: 'service', priceMode: 'negotiable' });
    expect(parsed).not.toHaveProperty('amountQ');
  });
  it('refuses an amount together with negotiable', () => {
    expect(CreateListing.safeParse({ ...service, priceMode: 'negotiable', amountQ: 100 }).success).toBe(false);
  });
  it('still requires amount and quantity for a priced service', () => {
    expect(CreateListing.safeParse({ ...service, priceMode: 'unit' }).success).toBe(false);
    expect(CreateListing.safeParse({ ...service, priceMode: 'unit', amountQ: 5_000 }).success).toBe(false);
    expect(CreateListing.safeParse({ ...service, priceMode: 'unit', amountQ: 5_000, quantity: 1 }).success).toBe(true);
  });
  it('keeps negotiable out of other categories', () => {
    const land = {
      category: 'land', title: 'Torpaq sahəsi', unit: 'sot', land: {}, priceMode: 'negotiable', quantity: 10,
    };
    expect(CreateListing.safeParse(land).success).toBe(false);
    expect(CreateListing.safeParse({ ...land, priceMode: 'total', amountQ: 100_000 }).success).toBe(true);
  });
});

describe('priceColumns', () => {
  it('stores no amounts for a negotiable price', () => {
    expect(priceColumns({ priceMode: 'negotiable' })).toEqual({
      priceMode: 'negotiable', priceTotalQ: null, priceUnitQ: null, quantity: null,
    });
    expect(priceColumns({ priceMode: 'negotiable', quantity: 2.5 })).toMatchObject({ quantity: '2.5' });
  });
  it('derives both prices and keeps the typed mode', () => {
    expect(priceColumns({ priceMode: 'unit', amountQ: 2_000, quantity: 3 })).toEqual({
      priceMode: 'unit', priceTotalQ: 6_000, priceUnitQ: 2_000, quantity: '3',
    });
    expect(priceColumns({ priceMode: 'total', amountQ: 9_000, quantity: 3 })).toMatchObject({ priceMode: 'total', priceUnitQ: 3_000 });
  });
  it('rejects missing or out-of-range prices', () => {
    expect(priceColumns({ priceMode: 'total', quantity: 3 })).toBeNull();
    expect(priceColumns({ priceMode: 'unit', amountQ: MAX_PRICE_Q, quantity: 2 })).toBeNull();
    expect(priceColumns({ priceMode: 'total', amountQ: MAX_PRICE_Q, quantity: 0.5 })).toBeNull();
  });
});
