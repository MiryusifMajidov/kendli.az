import { UNIT_LABEL_AZ, formatAzn, type Unit } from "@kendli/shared";
import { UNIT_LABEL_RU } from "@/i18n/account";

export function unitLabel(unit: string | null, lang: "az" | "ru"): string | null {
  if (!unit) return null;
  return lang === "ru" ? UNIT_LABEL_RU[unit] ?? unit : UNIT_LABEL_AZ[unit as Unit] ?? unit;
}

/** "120 ₼ / sot" in the seller's own unit, hidden for single items (same rule as ListingCard). */
export function perUnitText(l: { priceUnitQ: number | null; unit: string | null; quantity: string | number | null }, lang: "az" | "ru") {
  if (l.priceUnitQ == null || !l.unit || l.unit === "eded" || Number(l.quantity) === 1) return null;
  return `${formatAzn(l.priceUnitQ)} / ${unitLabel(l.unit, lang)}`;
}
