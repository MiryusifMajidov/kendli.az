import { z } from 'zod';
import { decodeCursor } from './engagement.logic.js';

const Cursor = z
  .string()
  .max(200)
  .refine((v) => decodeCursor(v) !== null, { message: 'cursor_invalid' });

export const PageQuery = z.object({
  cursor: Cursor.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type PageQueryInput = z.infer<typeof PageQuery>;

export const CreateComment = z.object({
  body: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine((v) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(v), { message: 'control_characters' }),
  parentId: z.uuid().optional(),
});
export type CreateCommentInput = z.infer<typeof CreateComment>;

export const LISTING_EVENT_TYPES = ['view', 'phone_click', 'whatsapp_click', 'message_start', 'share'] as const;
export type ListingEventType = (typeof LISTING_EVENT_TYPES)[number];

export const RecordEvent = z.object({ type: z.enum(LISTING_EVENT_TYPES) });
export type RecordEventInput = z.infer<typeof RecordEvent>;
