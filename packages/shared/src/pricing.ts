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
