import { z } from 'zod';

export type Lang = 'az' | 'ru';

const FOLD_MAP: Record<string, string> = {
  ə: 'e', ı: 'i', ö: 'o', ü: 'u', ğ: 'g', ş: 's', ç: 'c', ё: 'е',
};

/**
 * Lowercases and strips Azerbaijani diacritics so users typing on a Russian/English keyboard
 * (or without special letters) still match. "İ" is lowercased explicitly because the default
 * locale turns it into "i" + combining dot. Punctuation is dropped, which also removes LIKE wildcards.
 */
export function foldName(input: string): string {
  return input
    .normalize('NFC')
    .replace(/İ/g, 'i')
    .toLowerCase()
    .replace(/./gu, (ch) => FOLD_MAP[ch] ?? ch)
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const langSchema = z.enum(['az', 'ru']).default('az');

export const DistrictsQuery = z.object({ lang: langSchema });
export type DistrictsQuery = z.infer<typeof DistrictsQuery>;

export const DistrictIdParam = z.coerce.number().int().min(1).max(32767);

export const VillagesQuery = z.object({
  q: z.string().trim().max(60).optional().transform((q) => (q ? foldName(q) : '')),
  lang: langSchema,
});
export type VillagesQuery = z.infer<typeof VillagesQuery>;

/** A blank query value must fail rather than coerce to 0 (a point in the Gulf of Guinea). */
const queryNumber = z.string().trim().min(1).pipe(z.coerce.number());

export const ReverseQuery = z.object({
  lat: queryNumber.pipe(z.number().min(-90).max(90)),
  lng: queryNumber.pipe(z.number().min(-180).max(180)),
  lang: langSchema,
});
export type ReverseQuery = z.infer<typeof ReverseQuery>;

/**
 * Village names: letters of any script, digits, spaces and the punctuation real place names use.
 * Inner whitespace is collapsed so "Yuxarı  Qışlaq" cannot be stored beside "Yuxarı Qışlaq".
 */
const villageName = z
  .string()
  .transform((s) => s.normalize('NFC').replace(/\s+/g, ' ').trim())
  .pipe(
    z
      .string()
      .min(2)
      .max(80)
      .regex(/^[\p{L}\p{M}\p{N} .'()-]+$/u, 'invalid characters in name'),
  );

/**
 * Generous bounding box around Azerbaijan, Nakhchivan included. Rejects swapped lat/lng,
 * the usual mistake when coordinates are copied from a map.
 */
export const AZ_BOUNDS = { minLat: 38.2, maxLat: 42.0, minLng: 44.6, maxLng: 51.0 } as const;

export const CreateVillageBody = z
  .object({
    districtId: z.number().int().min(1).max(32767),
    nameAz: villageName,
    nameRu: villageName.optional(),
    lat: z.number().min(AZ_BOUNDS.minLat).max(AZ_BOUNDS.maxLat).optional(),
    lng: z.number().min(AZ_BOUNDS.minLng).max(AZ_BOUNDS.maxLng).optional(),
  })
  .strict()
  .refine((b) => (b.lat === undefined) === (b.lng === undefined), {
    message: 'lat and lng must be given together',
    path: ['lat'],
  })
  .refine((b) => foldName(b.nameAz).length >= 2, { message: 'name too short', path: ['nameAz'] });
export type CreateVillageBody = z.infer<typeof CreateVillageBody>;

export interface DistrictRow {
  id: number;
  nameAz: string;
  nameRu: string;
  kind: 'city' | 'rayon';
  sort: number;
}

export interface DistrictView {
  id: number;
  name: string;
  kind: 'city' | 'rayon';
}

/** Orders by sort, then by name using the language's collation (Ş after S, Ə after E in az). */
export function toDistrictList(rows: DistrictRow[], lang: Lang): DistrictView[] {
  const collator = new Intl.Collator(lang);
  return rows
    .map((r) => ({ sort: r.sort, view: { id: r.id, name: lang === 'ru' ? r.nameRu : r.nameAz, kind: r.kind } }))
    .sort((a, b) => a.sort - b.sort || collator.compare(a.view.name, b.view.name))
    .map((r) => r.view);
}

export const REVERSE_MAX_DISTANCE_M = 60_000;
export const VILLAGE_SEARCH_LIMIT = 50;
