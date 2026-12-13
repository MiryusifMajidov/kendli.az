import { derivePrice } from '@kendli/shared';
import { MAX_PRICE_Q } from './listings.dto.js';

export type StoredPriceMode = 'total' | 'unit' | 'negotiable';

export interface PriceColumns {
  priceMode: StoredPriceMode;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  /** numeric(14,3) as text, or null when a negotiable service gave no quantity. */
  quantity: string | null;
}

/**
 * Turns the seller's price input into stored columns. A negotiable price ("Razılaşma ilə") stores no
 * amounts at all; every other mode derives both total and unit price. Returns null for an invalid price.
 */
export function priceColumns(input: { priceMode: StoredPriceMode; amountQ?: number; quantity?: number }): PriceColumns | null {
  const quantity = input.quantity === undefined ? null : String(input.quantity);
  if (input.priceMode === 'negotiable') {
    return { priceMode: 'negotiable', priceTotalQ: null, priceUnitQ: null, quantity };
  }
  if (input.amountQ === undefined || input.quantity === undefined) return null;
  const price = derivePrice({ mode: input.priceMode, amountQ: input.amountQ, quantity: input.quantity });
  // Same bounds as PATCH (planListingEdit): a tiny quantity must not push the unit price past the cap.
  if (!price || price.totalQ > MAX_PRICE_Q || price.unitQ > MAX_PRICE_Q) return null;
  return { priceMode: input.priceMode, priceTotalQ: price.totalQ, priceUnitQ: price.unitQ, quantity };
}
