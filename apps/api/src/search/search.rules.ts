import type { LandFeature, SearchFiltersInput } from './search.dto.js';
import { azFold } from './search.normalize.js';
import { buildTextTerms, type TextTerm } from './smart-search.rules.js';

export { azFold };

const MAX_WORDS = 6;
const MIN_WORD_LENGTH = 2;

/** Folds the free-text query into distinct words; every word must match somewhere in the listing. */
export function splitWords(q: string | undefined): string[] {
  if (!q) return [];
  const words = azFold(q)
    .split(/[\s,.;:!?()"'«»/\\-]+/u)
    .filter((w) => w.length >= MIN_WORD_LENGTH);
  return [...new Set(words)].slice(0, MAX_WORDS);
}

/** Wraps a folded word into an ILIKE pattern, escaping LIKE wildcards so user input stays literal. */
export function containsPattern(word: string): string {
  return `%${word.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

/** toPrecision trims binary noise first, so 1.005 manat becomes 101 qəpik rather than 100. */
export function manatToQepik(manat: number): number {
  return Math.round(Number((manat * 100).toPrecision(12)));
}

/** Land area is stored in the seller's unit; 1 ha = 100 sot. */
export const SOT_PER_HECTARE = 100;

export interface AreaRange { unit: 'sot' | 'ha'; min?: number; max?: number }

/** Expresses a sot range in every area unit, so quantity is compared in the seller's own unit. */
export function areaRangesFromSot(minSot: number | undefined, maxSot: number | undefined): AreaRange[] {
  if (minSot === undefined && maxSot === undefined) return [];
  const toHa = (v: number | undefined) => (v === undefined ? undefined : v / SOT_PER_HECTARE);
  return [
    { unit: 'sot', min: minSot, max: maxSot },
    { unit: 'ha', min: toHa(minSot), max: toHa(maxSot) },
  ];
}

export interface UnitPriceFilter { unit: string; minQ?: number; maxQ?: number }

/** Units that measure the same thing: how many of the smaller unit (sot, kq) one of the larger holds. */
export const LARGE_UNITS = {
  ha: { base: 'sot', size: SOT_PER_HECTARE },
  ton: { base: 'kq', size: 1000 },
} as const;

/** The unit price range in every compatible unit, so 100 ₼ per sot also finds land priced per hectare. */
export function unitPriceRanges(f: UnitPriceFilter): UnitPriceFilter[] {
  const range = (unit: string, factor: number) => ({
    unit,
    // Prices are whole qəpik: rounding inwards keeps the bound exact.
    minQ: f.minQ === undefined ? undefined : Math.ceil(f.minQ * factor),
    maxQ: f.maxQ === undefined ? undefined : Math.floor(f.maxQ * factor),
  });
  for (const [large, { base, size }] of Object.entries(LARGE_UNITS)) {
    if (f.unit === base) return [f, range(large, size)];
    if (f.unit === large) return [f, range(base, 1 / size)];
  }
  return [f];
}

export interface SearchFilterSpec {
  category?: 'land' | 'machinery' | 'market' | 'service';
  dealType?: 'sale' | 'rent';
  typeId?: number;
  districtId?: number;
  priceTotalMinQ?: number;
  priceTotalMaxQ?: number;
  unitPrice?: UnitPriceFilter;
  /** Empty when there is no area filter; otherwise a listing matches if it falls in any range. */
  areaRanges: AreaRange[];
  features: LandFeature[];
  /** One entry per query word (stem, synonyms, typo stem); every word must match. */
  textTerms: TextTerm[];
}

/** Turns validated user filters (manat, sot, free text) into database terms (qəpik, folded patterns). */
export function buildFilterSpec(f: SearchFiltersInput): SearchFilterSpec {
  const features = [...new Set(f.features ?? [])];
  const areaRanges = areaRangesFromSot(f.areaMinSot, f.areaMaxSot);
  const landOnly = areaRanges.length > 0 || features.length > 0;
  const toQ = (v: number | undefined) => (v === undefined ? undefined : manatToQepik(v));
  return {
    category: landOnly ? 'land' : f.category,
    dealType: f.dealType,
    typeId: f.typeId,
    districtId: f.districtId,
    priceTotalMinQ: toQ(f.priceMin),
    priceTotalMaxQ: toQ(f.priceMax),
    unitPrice: f.unit
      ? { unit: f.unit, minQ: toQ(f.unitPriceMin), maxQ: toQ(f.unitPriceMax) }
      : undefined,
    areaRanges,
    features,
    textTerms: buildTextTerms(f.q),
  };
}

export interface Bbox { minLng: number; minLat: number; maxLng: number; maxLat: number }

/** Roughly Azerbaijan including Nakhchivan; the map never needs points outside it. */
export const AZ_BOUNDS: Bbox = { minLng: 44, minLat: 38, maxLng: 51, maxLat: 42 };

/** Parses "minLng,minLat,maxLng,maxLat"; returns null when malformed, inverted or outside AZ_BOUNDS. */
export function parseBbox(raw: string): Bbox | null {
  const parts = raw.split(',');
  if (parts.length !== 4 || parts.some((p) => p.trim() === '')) return null;
  const [minLng, minLat, maxLng, maxLat] = parts.map(Number);
  if (![minLng, minLat, maxLng, maxLat].every(Number.isFinite)) return null;
  if (minLng >= maxLng || minLat >= maxLat) return null;
  const inside =
    minLng >= AZ_BOUNDS.minLng && maxLng <= AZ_BOUNDS.maxLng && minLat >= AZ_BOUNDS.minLat && maxLat <= AZ_BOUNDS.maxLat;
  return inside ? { minLng, minLat, maxLng, maxLat } : null;
}

export const PHOTO_SIZES = [1600, 960, 400] as const;
export type PhotoSize = (typeof PHOTO_SIZES)[number];

export function photoUrl(publicBase: string, objectKey: string, size: PhotoSize): string {
  return `${publicBase.replace(/\/+$/, '')}/${objectKey}/${size}.webp`;
}

export function photoUrls(publicBase: string, objectKey: string): Record<PhotoSize, string> {
  return {
    1600: photoUrl(publicBase, objectKey, 1600),
    960: photoUrl(publicBase, objectKey, 960),
    400: photoUrl(publicBase, objectKey, 400),
  };
}

export interface ListingVisibility {
  status: string;
  ownerId: string;
  /** The seller account is deleted or blocked. */
  sellerHidden: boolean;
}

/** The public sees active and sold listings of live sellers; the owner may also preview their own other ones. */
export function canViewListing(l: ListingVisibility, viewerId: string | undefined): boolean {
  if (viewerId !== undefined && viewerId === l.ownerId) return true;
  return (l.status === 'active' || l.status === 'sold') && !l.sellerHidden;
}
