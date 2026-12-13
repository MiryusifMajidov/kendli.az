/** Azerbaijani mobile prefixes (Azercell, Bakcell, Nar, Naxtel). */
const MOBILE_PREFIXES = ['10', '50', '51', '55', '60', '70', '77', '99'];

/** Normalises "050 123 45 67", "+994 50 1234567", "501234567" to "+994501234567"; null if not an AZ mobile. */
export function normalizeAzPhone(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('994')) digits = digits.slice(3);
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length !== 9 || !MOBILE_PREFIXES.includes(digits.slice(0, 2))) return null;
  return `+994${digits}`;
}
