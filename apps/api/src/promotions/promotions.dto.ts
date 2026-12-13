import { z } from 'zod';
import { PROMOTION_TYPES } from './promotions.rules.js';

export const CreatePromotion = z.object({ type: z.enum(PROMOTION_TYPES) }).strict();
export type CreatePromotionInput = z.infer<typeof CreatePromotion>;

export const PaymentWebhook = z.object({
  paymentId: z.uuid(),
  providerRef: z.string().trim().min(1).max(120),
  status: z.enum(['succeeded', 'failed']),
});
export type PaymentWebhookInput = z.infer<typeof PaymentWebhook>;

export const IapVerify = z
  .object({
    platform: z.enum(['ios', 'android']),
    listingId: z.uuid(),
    type: z.enum(PROMOTION_TYPES),
    receipt: z.string().min(1).max(20_000),
  })
  .strict();
export type IapVerifyInput = z.infer<typeof IapVerify>;

export const PaymentHistoryQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  before: z.iso.datetime({ offset: true }).optional(),
});
export type PaymentHistoryQueryInput = z.infer<typeof PaymentHistoryQuery>;
