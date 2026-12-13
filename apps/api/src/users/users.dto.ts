import { z } from 'zod';
import { MAX_PRICE_Q } from './users.rules.js';
import { BoundaryInput } from '../listings/boundary.js';

export const UpdateProfile = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    lang: z.enum(['az', 'ru']).optional(),
    fontScale: z.number().min(1).max(1.4).optional(),
  })
  .strict();
export type UpdateProfileInput = z.infer<typeof UpdateProfile>;

const cursorPage = {
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(200).optional(),
};

export const MyListingsQuery = z.object({
  status: z.enum(['pending', 'active', 'rejected', 'sold', 'archived']).optional(),
  ...cursorPage,
});
export type MyListingsQueryInput = z.infer<typeof MyListingsQuery>;

export const PageQuery = z.object(cursorPage);
export type PageQueryInput = z.infer<typeof PageQuery>;

export const EditListing = z
  .object({
    title: z.string().trim().min(3).max(60).optional(),
    description: z.string().trim().max(1000).optional(),
    /** 'negotiable' (service listings only) clears both prices; send it without amountQ, quantity optional. */
    priceMode: z.enum(['total', 'unit', 'negotiable']).optional(),
    amountQ: z.number().int().positive().max(MAX_PRICE_Q).optional(),
    // listings.quantity is numeric(14,3): more decimals would be rounded by Postgres after the price was derived.
    quantity: z
      .number()
      .min(0.001)
      .max(1e10)
      .refine((q) => Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-6, { message: 'at most 3 decimal places' })
      .optional(),
    dealType: z.enum(['sale', 'rent']).optional(),
    village: z
      .string()
      .trim()
      .max(80)
      .nullable()
      .transform((v) => (v === '' ? null : v))
      .optional(),
    districtId: z.number().int().positive().max(32767).nullable().optional(),
    /** Land only: the plot outline as [lng, lat] points (3–200, closed automatically); null removes it. */
    boundary: BoundaryInput.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'nothing to update' })
  .refine(
    (v) => {
      if (v.priceMode === 'negotiable') return v.amountQ === undefined;
      const given = [v.priceMode, v.amountQ, v.quantity].filter((x) => x !== undefined).length;
      return given === 0 || given === 3;
    },
    { message: 'priceMode, amountQ and quantity must be sent together', path: ['priceMode'] },
  );
export type EditListingInput = z.infer<typeof EditListing>;

export const SubmitVerification = z
  .object({
    frontKey: z.string().min(1).max(200),
    selfieKey: z.string().min(1).max(200),
  })
  .strict()
  .refine((v) => v.frontKey !== v.selfieKey, { message: 'frontKey and selfieKey must differ', path: ['selfieKey'] });
export type SubmitVerificationInput = z.infer<typeof SubmitVerification>;
