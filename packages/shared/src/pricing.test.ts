import { describe, expect, it } from 'vitest';
import { derivePrice, formatAzn, priceLabels } from './pricing.js';
import { unitLabel } from './units.js';

describe('derivePrice', () => {
  it('derives the unit price from a total', () => {
    expect(derivePrice({ mode: 'total', amountQ: 8_500_000, quantity: 200 })).toEqual({ totalQ: 8_500_000, unitQ: 42_500 });
  });
  it('derives the total from a unit price', () => {
    expect(derivePrice({ mode: 'unit', amountQ: 20, quantity: 3000 })).toEqual({ totalQ: 60_000, unitQ: 20 });
  });
  it('rejects empty or zero input', () => {
    expect(derivePrice({ mode: 'total', amountQ: 0, quantity: 10 })).toBeNull();
    expect(derivePrice({ mode: 'unit', amountQ: 100, quantity: 0 })).toBeNull();
  });
  it('refuses a unit price that rounds to zero qəpik', () => {
    expect(derivePrice({ mode: 'total', amountQ: 100, quantity: 1000 })).toBeNull();
  });
});

describe('formatAzn', () => {
  it('groups thousands and shows qəpik with a comma', () => {
    expect(formatAzn(8_500_000)).toBe('85 000 ₼');
    expect(formatAzn(55)).toBe('0,55 ₼');
    expect(formatAzn(42_550)).toBe('425,50 ₼');
  });
});

describe('priceLabels', () => {
  it('shows the unit price as the main line for a single unit (rent per day)', () => {
    expect(priceLabels({ priceTotalQ: 8_000, priceUnitQ: 8_000, unit: 'gun', quantity: 1 })).toEqual({ main: '80 ₼ / gün', perUnit: null });
    expect(priceLabels({ priceTotalQ: 8_000, priceUnitQ: 8_000, unit: 'gun', quantity: '1.000' }, 'ru')).toEqual({ main: '80 ₼ / день', perUnit: null });
  });
  it('shows the total and the unit price in the seller unit', () => {
    expect(priceLabels({ priceTotalQ: 8_500_000, priceUnitQ: 42_500, unit: 'sot', quantity: '200' })).toEqual({ main: '85 000 ₼', perUnit: '425 ₼ / sot' });
    expect(priceLabels({ priceTotalQ: 8_500_000, priceUnitQ: 42_500, unit: 'sot', quantity: 200 }, 'ru')).toEqual({ main: '85 000 ₼', perUnit: '425 ₼ / сот' });
  });
  it('hides the unit price for items', () => {
    expect(priceLabels({ priceTotalQ: 50_000, priceUnitQ: 5_000, unit: 'eded', quantity: 10 })).toEqual({ main: '500 ₼', perUnit: null });
    expect(priceLabels({ priceTotalQ: 5_000, priceUnitQ: 5_000, unit: 'eded', quantity: 1 })).toEqual({ main: '50 ₼', perUnit: null });
  });
  it('returns null for a negotiable price', () => {
    expect(priceLabels({ priceTotalQ: null, priceUnitQ: null, unit: 'sot', quantity: 10 })).toEqual({ main: null, perUnit: null });
  });
  it('shows the unit price when the quantity is unknown', () => {
    expect(priceLabels({ priceTotalQ: null, priceUnitQ: 2_000, unit: 'kq', quantity: null })).toEqual({ main: '20 ₼ / kq', perUnit: null });
  });
});

describe('unitLabel', () => {
  it('translates units and passes unknown ones through', () => {
    expect(unitLabel('ha', 'az')).toBe('hektar');
    expect(unitLabel('ha', 'ru')).toBe('га');
    expect(unitLabel('xyz', 'ru')).toBe('xyz');
  });
});
