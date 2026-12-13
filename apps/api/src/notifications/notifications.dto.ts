import { z } from 'zod';
import { NOTIFICATION_TYPES } from './templates.js';

export const InboxQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type InboxQueryInput = z.infer<typeof InboxQuery>;

/** FCM tokens use [A-Za-z0-9_:-]; save and delete share this shape so every saved token can also be deleted. */
const PushToken = z.string().min(1).max(400).regex(/^[\w:.-]+$/);

export const PushTokenBody = z.object({
  token: z.string().trim().pipe(PushToken),
  platform: z.enum(['android', 'ios', 'web']),
});
export type PushTokenInput = z.infer<typeof PushTokenBody>;

export const PushTokenParam = PushToken;

export const PrefBody = z.object({
  type: z.enum(NOTIFICATION_TYPES),
  enabled: z.boolean(),
});
export type PrefInput = z.infer<typeof PrefBody>;

export interface InboxCursor {
  /** created_at as ISO-8601 UTC with Postgres' full microsecond precision. */
  c: string;
  id: string;
}

const CursorShape = z.object({ c: z.iso.datetime(), id: z.uuid() });

export function encodeCursor(c: InboxCursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

/** Returns null for anything malformed so a tampered cursor is a 400, not a 500. */
export function decodeCursor(raw: string): InboxCursor | null {
  try {
    const parsed = CursorShape.safeParse(JSON.parse(Buffer.from(raw, 'base64url').toString()));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
