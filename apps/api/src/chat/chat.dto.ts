import { z } from 'zod';

export const CreateConversation = z.object({ listingId: z.uuid() });
export type CreateConversationInput = z.infer<typeof CreateConversation>;

const MediaKey = z.string().min(1).max(200);

export const SendMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), body: z.string().trim().min(1).max(2000) }),
  z.object({ type: z.literal('voice'), mediaKey: MediaKey, durationS: z.number().int().min(1).max(60) }),
  z.object({ type: z.literal('image'), mediaKey: MediaKey }),
]);
export type SendMessageInput = z.infer<typeof SendMessage>;

export const MessagesQuery = z.object({ cursor: z.string().min(1).max(200).optional() });
export type MessagesQueryInput = z.infer<typeof MessagesQuery>;

export const TypingPayload = z.object({ conversationId: z.uuid() });
