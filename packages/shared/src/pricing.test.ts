import { describe, expect, it } from 'vitest';
import { derivePrice, formatAzn } from './pricing.js';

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
