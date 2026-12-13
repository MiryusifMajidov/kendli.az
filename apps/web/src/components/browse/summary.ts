import { formatAzn } from "@kendli/shared";
import type { BrowseStrings } from "@/i18n/browse";
import { unitFor, type Category, type FilterUnit, type Filters } from "./params";

export function categoryHeading(s: BrowseStrings, category: Category | undefined): string {
  switch (category) {
    case "land": return s.headingLand;
    case "machinery": return s.headingMachinery;
    case "market": return s.headingMarket;
    case "service": return s.headingService;
    default: return s.headingAll;
  }
}

export function unitLabel(s: BrowseStrings, unit: FilterUnit): string {
  return unit === "sot" ? s.unitSot : unit === "kq" ? s.unitKq : s.unitGun;
}

const toQ = (manat: number) => Math.round(manat * 100);

function rangeText(lo: number | undefined, hi: number | undefined, fmt: (n: number) => string): string | null {
  if (lo === undefined && hi === undefined) return null;
  if (lo !== undefined && hi !== undefined) return `${fmt(lo)} – ${fmt(hi)}`;
  return lo !== undefined ? `≥ ${fmt(lo)}` : `≤ ${fmt(hi!)}`;
}

/** Short human description of a search, e.g. "Torpaq sahələri · “bağ” · Quba · 1 000 – 5 000 ₼". */
export function describeFilters(f: Filters, s: BrowseStrings, districtName?: string): string[] {
  const parts: string[] = [categoryHeading(s, f.category)];
  if (f.q) parts.push(`“${f.q}”`);
  if (districtName) parts.push(districtName);
  if (f.dealType) parts.push(f.dealType === "sale" ? s.dealSale : s.dealRent);
  const price = rangeText(f.priceMin, f.priceMax, (n) => formatAzn(toQ(n)));
  if (price) parts.push(price);
  const unit = unitFor(f.category, f.dealType);
  const unitPrice = unit ? rangeText(f.unitPriceMin, f.unitPriceMax, (n) => formatAzn(toQ(n))) : null;
  if (unit && unitPrice) parts.push(`${unitPrice} / ${unitLabel(s, unit)}`);
  const area = rangeText(f.areaMinSot, f.areaMaxSot, (n) => String(n).replace(".", ","));
  if (area) parts.push(`${area} ${s.unitSot}`);
  for (const feat of f.features) parts.push(s[feat]);
  return parts;
}

/** Label stored with a saved search; the API accepts at most 60 characters. */
export function savedSearchLabel(f: Filters, s: BrowseStrings, districtName?: string): string {
  const text = describeFilters(f, s, districtName).join(" · ");
  return text.length <= 60 ? text : `${text.slice(0, 59).trimEnd()}…`;
}

/** Friendly text for an error code returned by the saved-search actions. */
export function savedSearchError(s: BrowseStrings, code: string): string {
  switch (code) {
    case "saved_search_limit": return s.errSavedLimit;
    case "saved_search_not_found": return s.errNotFound;
    case "validation_failed":
    case "bad_request": return s.errSavedInvalid;
    case "network": return s.errNetwork;
    default: return s.errGeneric;
  }
}
