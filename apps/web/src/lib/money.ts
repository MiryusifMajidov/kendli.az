/** Whole manats: plain digits, or groups of three split by one kind of separator ("45 000", "1.234.500"). */
const WHOLE = /^(?:\d+|[1-9]\d{0,2}(?:([\s.,])\d{3})(?:\1\d{3})*)$/;

/**
 * Manat as typed → integer qəpik; NaN for anything that is not clearly an amount.
 * Three digits after a separator are thousands ("45.000" is 45 000 ₼), one or two at the end are qəpik ("45,50").
 * Only for money: quantities may have three decimals and keep their own parsing.
 */
export function parseManatToQ(raw: string): number {
  // Every kind of space (no-break ones come with pasted text) counts as the same separator.
  const text = raw.trim().replace(/\s/g, " ");
  const decimals = /^(.*\d)([.,])(\d{1,2})$/.exec(text);
  const whole = decimals ? decimals[1] : text;
  const groups = WHOLE.exec(whole);
  // "1.234.50": the same sign cannot split both thousands and qəpik.
  if (!groups || (decimals && groups[1] === decimals[2])) return NaN;
  const q = Number(whole.replace(/\D/g, "")) * 100 + (decimals ? Number(decimals[3].padEnd(2, "0")) : 0);
  return Number.isSafeInteger(q) ? q : NaN;
}
