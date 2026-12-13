import { unitLabel, type Lang } from './units.js';

/**
 * Money is stored as integer qəpik (1 ₼ = 100 qəpik) so sums never drift.
 * The seller types either the total price or the price of one unit; the other is derived.
 */
export type PriceMode = 'total' | 'unit';

export interface PriceInput {
  mode: PriceMode;
  /** Amount the seller typed, in qəpik. */
  amountQ: number;
  /** Quantity in the seller's unit (area in sot/ha, kq, baş...). */
  quantity: number;
}

export interface PriceResult {
  totalQ: number;
  unitQ: number;
}

export function derivePrice({ mode, amountQ, quantity }: PriceInput): PriceResult | null {
  if (!Number.isFinite(amountQ) || !Number.isFinite(quantity) || amountQ <= 0 || quantity <= 0) {
    return null;
  }
  if (mode === 'total') {
    const unitQ = Math.round(amountQ / quantity);
    // A unit price that rounds to 0 qəpik would show as "0 ₼ / sot": refuse instead.
    return unitQ < 1 ? null : { totalQ: Math.round(amountQ), unitQ };
  }
  return { totalQ: Math.round(amountQ * quantity), unitQ: Math.round(amountQ) };
}

/** "85 000 ₼", "0,55 ₼" — Azerbaijani grouping with a space and a decimal comma. */
export function formatAzn(q: number): string {
  const manat = Math.floor(Math.abs(q) / 100);
  const qepik = Math.abs(q) % 100;
  const grouped = String(manat).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const sign = q < 0 ? '−' : '';
  return `${sign}${grouped}${qepik ? ',' + String(qepik).padStart(2, '0') : ''} ₼`;
}

export interface PriceLabelInput {
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  unit: string | null;
  quantity: string | number | null;
}

export interface PriceLabels {
  /** Big price line; null means "negotiable" — the caller prints its own text. */
  main: string | null;
  /** "425 ₼ / sot" in the seller's own unit; null when it would add nothing (single item, 'eded'). */
  perUnit: string | null;
}

/**
 * Price lines shown on cards and listing pages.
 * - Quantity 1 of a real unit (rent per day, service per sot): "80 ₼ / gün" as the main line, no second line.
 * - Otherwise the total, plus the unit price in the seller's unit (never for 'eded').
 */
export function priceLabels({ priceTotalQ, priceUnitQ, unit, quantity }: PriceLabelInput, lang: Lang = 'az'): PriceLabels {
  const hasUnit = priceUnitQ != null && !!unit && unit !== 'eded';
  const perUnitText = hasUnit ? `${formatAzn(priceUnitQ)} / ${unitLabel(unit, lang)}` : null;
  const single = quantity != null && quantity !== '' && Number(quantity) === 1;
  if (perUnitText && (single || priceTotalQ == null)) return { main: perUnitText, perUnit: null };
  if (priceTotalQ == null) return { main: priceUnitQ != null ? formatAzn(priceUnitQ) : null, perUnit: null };
  return { main: formatAzn(priceTotalQ), perUnit: single ? null : perUnitText };
}
