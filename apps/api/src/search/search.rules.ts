import type { LandFeature, SearchFiltersInput } from './search.dto.js';

/**
 * Pre-folds search text for word splitting and de-duplication. General accent stripping is left to the
 * SQL az_fold(), which is applied to both the column and the pattern: unaccent's rules differ from
 * Unicode mark removal (e.g. Cyrillic й must stay й to meet the folded column).
 */
export function azFold(text: string): string {
  const az: Record<string, string> = {
    İ: 'i', I: 'i', ı: 'i', Ə: 'e', ə: 'e', Ö: 'o', ö: 'o', Ü: 'u', ü: 'u', Ğ: 'g', ğ: 'g', Ş: 's', ş: 's', Ç: 'c', ç: 'c',
  };
  return text
    .normalize('NFC')
    .replace(/[İIıƏəÖöÜüĞğŞşÇç]/g, (ch) => az[ch] ?? ch)
    .toLowerCase()
    .replace(/̇/g, '');
}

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

export interface SearchFilterSpec {
  category?: 'land' | 'machinery' | 'market' | 'service';
  dealType?: 'sale' | 'rent';
  typeId?: number;
  districtId?: number;
  priceTotalMinQ?: number;
  priceTotalMaxQ?: number;
  unitPrice?: { unit: string; minQ?: number; maxQ?: number };
  /** Empty when there is no area filter; otherwise a listing matches if it falls in any range. */
  areaRanges: AreaRange[];
  features: LandFeature[];
  /** ILIKE patterns over az_fold()-ed text, one per word. */
  textPatterns: string[];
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
    textPatterns: splitWords(f.q).map(containsPattern),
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

/** The public sees active listings of live sellers; the owner may also preview their own other ones. */
export function canViewListing(l: ListingVisibility, viewerId: string | undefined): boolean {
  if (viewerId !== undefined && viewerId === l.ownerId) return true;
  return l.status === 'active' && !l.sellerHidden;
}
