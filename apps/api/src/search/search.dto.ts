import { z } from 'zod';
import { UNITS } from '@sifte/shared';

export const ALL_UNITS = [...new Set(Object.values(UNITS).flat())] as [string, ...string[]];
export const LAND_FEATURES = ['hasWater', 'hasDocument', 'nearRoad', 'hasPower'] as const;
export type LandFeature = (typeof LAND_FEATURES)[number];

const CATEGORY = z.enum(['land', 'machinery', 'market', 'service']);
/** Manat amounts as typed by users; 10 million AZN is far above any real listing. */
const manat = z.coerce.number().finite().min(0).max(10_000_000);
const sot = z.coerce.number().finite().min(0).max(1_000_000);

/** Accepts "hasWater,nearRoad" from a query string or ["hasWater"] from a JSON body. */
const features = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : v),
  z.array(z.enum(LAND_FEATURES)).max(LAND_FEATURES.length),
);

const filterShape = {
  q: z.string().trim().max(100).optional(),
  category: CATEGORY.optional(),
  dealType: z.enum(['sale', 'rent']).optional(),
  typeId: z.coerce.number().int().positive().max(32_767).optional(),
  districtId: z.coerce.number().int().positive().max(2_147_483_647).optional(),
  priceMin: manat.optional(),
  priceMax: manat.optional(),
  unit: z.enum(ALL_UNITS).optional(),
  unitPriceMin: manat.optional(),
  unitPriceMax: manat.optional(),
  areaMinSot: sot.optional(),
  areaMaxSot: sot.optional(),
  features: features.optional(),
};

type FilterShape = { [K in keyof typeof filterShape]: z.infer<(typeof filterShape)[K]> };

function checkRanges(v: Partial<FilterShape>, ctx: z.RefinementCtx) {
  const pairs = [
    ['priceMin', 'priceMax'],
    ['unitPriceMin', 'unitPriceMax'],
    ['areaMinSot', 'areaMaxSot'],
  ] as const;
  for (const [min, max] of pairs) {
    const lo = v[min];
    const hi = v[max];
    if (lo !== undefined && hi !== undefined && lo > hi) {
      ctx.addIssue({ code: 'custom', path: [min], message: `${min} must not exceed ${max}` });
    }
  }
  if ((v.unitPriceMin !== undefined || v.unitPriceMax !== undefined) && !v.unit) {
    ctx.addIssue({ code: 'custom', path: ['unit'], message: 'unit is required for a unit price filter' });
  }
  const landOnly = v.areaMinSot !== undefined || v.areaMaxSot !== undefined || (v.features?.length ?? 0) > 0;
  if (landOnly && v.category && v.category !== 'land') {
    ctx.addIssue({ code: 'custom', path: ['category'], message: 'area and features filters apply to land only' });
  }
}

export const SearchFilters = z.object(filterShape).superRefine(checkRanges);
export type SearchFiltersInput = z.infer<typeof SearchFilters>;

/** smart=1: read district, category, price cap and area out of q (explicit filters still win). */
const smart = z.enum(['0', '1', 'true', 'false']).transform((v) => v === '1' || v === 'true').optional();

export const SEARCH_SORTS = ['newest', 'price_asc', 'price_desc', 'unit_price_asc'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export const SearchQuery = z
  .object({
    ...filterShape,
    sort: z.enum(SEARCH_SORTS).default('newest'),
    page: z.coerce.number().int().min(1).max(50).default(1),
    limit: z.coerce.number().int().min(1).max(40).default(20),
    smart,
  })
  .superRefine(checkRanges);
export type SearchQueryInput = z.infer<typeof SearchQuery>;

/** The filters of a search, so the map shows the same listings as the list it was opened from. */
export const MapQuery = z.object({ ...filterShape, smart, bbox: z.string().max(100) }).superRefine(checkRanges);
export type MapQueryInput = z.infer<typeof MapQuery>;

export const CreateSavedSearch = z.object({
  label: z.string().trim().min(1).max(60),
  query: SearchFilters,
});
export type CreateSavedSearchInput = z.infer<typeof CreateSavedSearch>;

export const SuggestQuery = z.object({
  q: z.string().max(200).default(''),
  lang: z.enum(['az', 'ru']).default('az'),
});
export type SuggestQueryInput = z.infer<typeof SuggestQuery>;

/** Apps report a submitted search; overly long or unsafe text is accepted but not stored. */
export const LogSearch = z.object({
  q: z.string().max(200),
});
export type LogSearchInput = z.infer<typeof LogSearch>;
