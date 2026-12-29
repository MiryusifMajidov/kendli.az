/**
 * Browse filters live in the URL. This module turns raw search params into a clean, validated filter
 * object and back, so every page state is shareable and back/forward works. Shared by server and client.
 */

import { parseManatToQ } from "../../lib/money";

export const CATEGORIES = ["land", "machinery", "market", "service"] as const;
export type Category = (typeof CATEGORIES)[number];
export const DEAL_TYPES = ["sale", "rent"] as const;
export type DealType = (typeof DEAL_TYPES)[number];
export const SORTS = ["newest", "price_asc", "price_desc", "unit_price_asc"] as const;
export type Sort = (typeof SORTS)[number];
export const FEATURES = ["hasWater", "hasDocument", "nearRoad", "hasPower"] as const;
export type Feature = (typeof FEATURES)[number];
export type FilterUnit = "sot" | "kq" | "gun";

/** Same ceilings as the API, so a valid URL never turns into a 400. */
const MAX_MANAT = 10_000_000;
const MAX_SOT = 1_000_000;
const MAX_PAGE = 50;
const MAX_Q = 100;

export interface Filters {
  q?: string;
  category?: Category;
  dealType?: DealType;
  districtId?: number;
  priceMin?: number;
  priceMax?: number;
  unitPriceMin?: number;
  unitPriceMax?: number;
  areaMinSot?: number;
  areaMaxSot?: number;
  features: Feature[];
  sort: Sort;
  page: number;
}

export type RawParams = Record<string, string | string[] | undefined>;

/** The only unit a category's unit price can be compared in (land: sot, market: kq, machinery rent: day). */
export function unitFor(category: Category | undefined, dealType: DealType | undefined): FilterUnit | undefined {
  if (category === "land") return "sot";
  if (category === "market") return "kq";
  if (category === "machinery" && dealType === "rent") return "gun";
  return undefined;
}

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function oneOf<T extends string>(list: readonly T[], v: string | undefined): T | undefined {
  return v && (list as readonly string[]).includes(v) ? (v as T) : undefined;
}

/** Parses typed money ("45.000", "1 200,50") into manat within [0, max]; anything else is ignored. */
export function parseMoney(v: string | undefined, max: number): number | undefined {
  const n = parseManatToQ(v ?? "") / 100;
  return n <= max ? n : undefined;
}

/** Parses a typed quantity ("1 200,50") into a number within [0, max]; anything else is ignored. */
export function parseAmount(v: string | undefined, max: number): number | undefined {
  if (v == null) return undefined;
  const cleaned = v.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
}

function range(lo: number | undefined, hi: number | undefined): [number | undefined, number | undefined] {
  return lo !== undefined && hi !== undefined && lo > hi ? [hi, lo] : [lo, hi];
}

function toRecord(sp: RawParams | URLSearchParams): RawParams {
  if (!(sp instanceof URLSearchParams)) return sp;
  const out: RawParams = {};
  for (const key of new Set(sp.keys())) {
    const all = sp.getAll(key);
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
}

export function parseFilters(input: RawParams | URLSearchParams): Filters {
  const sp = toRecord(input);
  const q = first(sp.q)?.trim().slice(0, MAX_Q) || undefined;
  const category = oneOf(CATEGORIES, first(sp.category));
  const dealType = oneOf(DEAL_TYPES, first(sp.dealType));
  const districtRaw = first(sp.districtId);
  const districtId = districtRaw && /^\d{1,9}$/.test(districtRaw) && Number(districtRaw) > 0 ? Number(districtRaw) : undefined;

  const [priceMin, priceMax] = range(parseMoney(first(sp.priceMin), MAX_MANAT), parseMoney(first(sp.priceMax), MAX_MANAT));
  const unit = unitFor(category, dealType);
  const [unitPriceMin, unitPriceMax] = unit
    ? range(parseMoney(first(sp.unitPriceMin), MAX_MANAT), parseMoney(first(sp.unitPriceMax), MAX_MANAT))
    : [undefined, undefined];
  const isLand = category === "land";
  const [areaMinSot, areaMaxSot] = isLand
    ? range(parseAmount(first(sp.areaMinSot), MAX_SOT), parseAmount(first(sp.areaMaxSot), MAX_SOT))
    : [undefined, undefined];

  const rawFeatures = ([] as string[]).concat(sp.features ?? []).flatMap((s) => s.split(","));
  const features = isLand ? FEATURES.filter((f) => rawFeatures.includes(f)) : [];

  let sort = oneOf(SORTS, first(sp.sort)) ?? "newest";
  if (sort === "unit_price_asc" && !unit) sort = "newest";
  const pageRaw = Number(first(sp.page));
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? Math.min(pageRaw, MAX_PAGE) : 1;

  return { q, category, dealType, districtId, priceMin, priceMax, unitPriceMin, unitPriceMax, areaMinSot, areaMaxSot, features, sort, page };
}

/** Canonical URL params: defaults and empty values are dropped so links stay short and comparable. */
export function filtersToParams(f: Filters, opts: { page?: number; sort?: boolean } = {}): URLSearchParams {
  const p = new URLSearchParams();
  const set = (k: string, v: string | number | undefined) => {
    if (v !== undefined && v !== "") p.set(k, String(v));
  };
  set("q", f.q);
  set("category", f.category);
  set("dealType", f.dealType);
  set("districtId", f.districtId);
  set("priceMin", f.priceMin);
  set("priceMax", f.priceMax);
  set("unitPriceMin", f.unitPriceMin);
  set("unitPriceMax", f.unitPriceMax);
  set("areaMinSot", f.areaMinSot);
  set("areaMaxSot", f.areaMaxSot);
  if (f.features.length) p.set("features", f.features.join(","));
  if (opts.sort !== false && f.sort !== "newest") p.set("sort", f.sort);
  const page = opts.page ?? f.page;
  if (page > 1) p.set("page", String(page));
  return p;
}

export function browseHref(f: Filters, opts: { page?: number; sort?: boolean; path?: string } = {}): string {
  const qs = filtersToParams(f, opts).toString();
  return `${opts.path ?? "/elanlar"}${qs ? `?${qs}` : ""}`;
}

/** Filter body in the API's SearchFilters shape (manat and sot, unit derived from the category). */
export function apiFilters(f: Filters): Record<string, string | number | string[]> {
  const out: Record<string, string | number | string[]> = {};
  const keys = ["q", "category", "dealType", "districtId", "priceMin", "priceMax", "unitPriceMin", "unitPriceMax", "areaMinSot", "areaMaxSot"] as const;
  for (const k of keys) {
    const v = f[k];
    if (v !== undefined) out[k] = v;
  }
  const unit = unitFor(f.category, f.dealType);
  if (unit && (f.unitPriceMin !== undefined || f.unitPriceMax !== undefined)) out.unit = unit;
  if (f.features.length) out.features = [...f.features];
  return out;
}

/** The filters alone as API query parameters; GET /listings/map takes them next to its bbox. */
export function filterApiParams(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(apiFilters(f))) p.set(k, Array.isArray(v) ? v.join(",") : String(v));
  return p;
}

/** Query string for GET /search/listings. */
export function searchApiQuery(f: Filters, page: number, limit: number): string {
  const p = filterApiParams(f);
  // The API sorts unit prices only within one unit; without it the order would mix sot with hectares.
  if (f.sort === "unit_price_asc" && !p.has("unit")) {
    const unit = unitFor(f.category, f.dealType);
    if (unit) p.set("unit", unit);
  }
  p.set("sort", f.sort);
  p.set("page", String(page));
  p.set("limit", String(limit));
  return p.toString();
}

/** Rebuilds browse filters from a stored saved-search query (API shape). */
export function filtersFromSaved(query: unknown): Filters {
  const raw: RawParams = {};
  if (query && typeof query === "object") {
    for (const [k, v] of Object.entries(query as Record<string, unknown>)) {
      if (Array.isArray(v)) raw[k] = v.map(String).join(",");
      else if (typeof v === "string" || typeof v === "number") raw[k] = String(v);
    }
  }
  return parseFilters(raw);
}

/** Number of narrowing filters (not q, category, sort or page), for the mobile "Filtr (3)" button. */
export function activeFilterCount(f: Filters): number {
  return (
    [f.dealType, f.districtId].filter((v) => v !== undefined).length +
    (f.priceMin !== undefined || f.priceMax !== undefined ? 1 : 0) +
    (f.unitPriceMin !== undefined || f.unitPriceMax !== undefined ? 1 : 0) +
    (f.areaMinSot !== undefined || f.areaMaxSot !== undefined ? 1 : 0) +
    f.features.length
  );
}

export function hasAnyFilter(f: Filters): boolean {
  return Boolean(f.q || f.category) || activeFilterCount(f) > 0;
}
