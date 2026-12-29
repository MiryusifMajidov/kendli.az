import { z } from 'zod';
import { UNITS } from '@sifte/shared';
import { BoundaryInput } from './boundary.js';

/** 100 million manat — anything above is a typo or abuse. */
export const MAX_PRICE_Q = 10_000_000_000;

const base = {
  /** Made once per draft, so a retry after a lost reply returns the first listing. */
  clientId: z.uuid().optional(),
  dealType: z.enum(['sale', 'rent']).default('sale'),
  title: z.string().trim().min(3).max(60),
  description: z.string().trim().max(1000).default(''),
  typeId: z.number().int().positive().optional(),
  otherText: z.string().trim().min(2).max(40).optional(),
  priceMode: z.enum(['total', 'unit']),
  /** Amount in qəpik as typed by the seller (total or per unit, see priceMode). */
  amountQ: z.number().int().positive().max(MAX_PRICE_Q),
  /** At most 3 decimals (e.g. 0.125 ha); stored as numeric(14,3). */
  quantity: z.number().positive().max(1e9).refine((q) => Number.isInteger(Math.round(q * 1000)) && Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-6, { message: 'max 3 decimals' }),
  districtId: z.number().int().positive().optional(),
  village: z.string().trim().max(80).optional(),
  location: z.object({ lat: z.number().min(38).max(42), lng: z.number().min(44).max(51) }).optional(),
};

export const CreateListing = z.discriminatedUnion('category', [
  z.object({
    category: z.literal('land'),
    ...base,
    unit: z.enum(UNITS.land),
    land: z.object({
      propertyType: z.string().max(32).optional(),
      landCategory: z.string().max(32).optional(),
      hasWater: z.boolean().default(false),
      hasDocument: z.boolean().default(false),
      nearRoad: z.boolean().default(false),
      hasPower: z.boolean().default(false),
    }),
    /** Plot outline drawn on the map: [lng, lat] points, 3–200, closed automatically. */
    boundary: BoundaryInput.optional(),
  }),
  z.object({
    category: z.literal('machinery'),
    ...base,
    unit: z.enum(['eded', ...UNITS.machineryRent]),
    machinery: z.object({
      brand: z.string().max(40).optional(),
      model: z.string().max(40).optional(),
      year: z.number().int().min(1950).max(2100).optional(),
      condition: z.enum(['new', 'used', 'repair']).optional(),
      engineHours: z.number().int().nonnegative().optional(),
      withDriver: z.boolean().optional(),
    }),
  }),
  z.object({
    category: z.literal('market'),
    ...base,
    unit: z.enum([...UNITS.product, ...UNITS.animal]),
    market: z.object({
      kind: z.enum(['product', 'animal']),
      productName: z.string().max(60).optional(),
      wholesale: z.boolean().optional(),
      minOrder: z.string().max(30).optional(),
      delivery: z.boolean().optional(),
      breed: z.string().max(40).optional(),
      ageMonths: z.number().int().nonnegative().optional(),
      sex: z.enum(['male', 'female']).optional(),
      weightKg: z.number().int().positive().optional(),
      vaccinated: z.boolean().optional(),
    }),
  }),
  z.object({
    category: z.literal('service'),
    ...base,
    /** 'negotiable' = "Razılaşma ilə": no price at all; amountQ must be omitted and quantity becomes optional. */
    priceMode: z.enum(['total', 'unit', 'negotiable']),
    amountQ: base.amountQ.optional(),
    quantity: base.quantity.optional(),
    unit: z.enum(UNITS.service),
    service: z.object({ ownEquipment: z.boolean().default(false) }),
  }),
]).superRefine((v, ctx) => {
  if (v.priceMode === 'negotiable') {
    if (v.amountQ !== undefined) ctx.addIssue({ code: 'custom', path: ['amountQ'], message: 'amountQ must be omitted for a negotiable price' });
    return;
  }
  if (v.amountQ === undefined) ctx.addIssue({ code: 'custom', path: ['amountQ'], message: 'amountQ is required' });
  if (v.quantity === undefined) ctx.addIssue({ code: 'custom', path: ['quantity'], message: 'quantity is required' });
});
export type CreateListingInput = z.infer<typeof CreateListing>;

export const ListQuery = z.object({
  category: z.enum(['land', 'machinery', 'market', 'service']).optional(),
  dealType: z.enum(['sale', 'rent']).optional(),
  districtId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /** Opaque cursor returned by the previous page. */
  cursor: z.string().optional(),
});
export type ListQueryInput = z.infer<typeof ListQuery>;
