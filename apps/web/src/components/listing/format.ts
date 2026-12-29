import type { ListingStrings } from "@/i18n/listing";

const UNIT_KEYS = ["sot", "ha", "kq", "ton", "eded", "yeshik", "kise", "bas", "saat", "gun", "ay"] as const;

/** Unit name in the visitor's language; unknown units are shown as stored. */
export function unitName(s: ListingStrings, unit: string): string {
  return (UNIT_KEYS as readonly string[]).includes(unit) ? s[`unit_${unit as (typeof UNIT_KEYS)[number]}`] : unit;
}

/** "12 sot" — trims the numeric(14,3) trailing zeros the API returns ("12.000"). */
export function quantityText(s: ListingStrings, quantity: string | number | null, unit: string | null, lang: "az" | "ru"): string | null {
  if (quantity == null || !unit) return null;
  const n = Number(quantity);
  if (!Number.isFinite(n)) return null;
  return `${n.toLocaleString(lang === "ru" ? "ru-RU" : "az-AZ", { maximumFractionDigits: 3 })} ${unitName(s, unit)}`;
}

export function countText(n: number, lang: "az" | "ru"): string {
  return n.toLocaleString(lang === "ru" ? "ru-RU" : "az-AZ");
}

export const CATEGORY_FALLBACK_PHOTO = {
  land: "/images/rows.webp",
  machinery: "/images/tractor.webp",
  market: "/images/carrots.webp",
  service: "/images/greenhouse.webp",
} as const;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
