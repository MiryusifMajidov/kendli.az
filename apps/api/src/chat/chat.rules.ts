/** Pure chat decisions, kept free of Nest/Drizzle so they can be unit-tested directly. */
import { isVoiceKeyOf } from '../media/media.helpers.js';

export type MessageType = 'text' | 'voice' | 'image';
export type ParticipantRole = 'buyer' | 'seller';

export interface ConversationParties {
  buyerId: string;
  sellerId: string;
}

export const PREVIEW_MAX = 80;
export const PAGE_SIZE = 30;
export const RATE_LIMIT_PER_MIN = 30;
/** New threads one buyer may open; writing in existing ones is not affected. */
export const NEW_CONVERSATIONS_PER_HOUR = 20;
export const NEW_CONVERSATIONS_PER_DAY = 60;

/** Fixed previews of media messages; the clients and the Russian notification translate these exact texts. */
export const VOICE_PREVIEW = 'Səsli mesaj';
export const IMAGE_PREVIEW = 'Şəkil';

export function participantRole(conv: ConversationParties | undefined, userId: string): ParticipantRole | null {
  if (!conv) return null;
  if (conv.buyerId === userId) return 'buyer';
  if (conv.sellerId === userId) return 'seller';
  return null;
}

export function otherParticipant(conv: ConversationParties, userId: string): string {
  return conv.buyerId === userId ? conv.sellerId : conv.buyerId;
}

export type StartConversationError = 'listing_not_found' | 'own_listing' | 'listing_unavailable';

/** Buyers may open a thread on someone else's listing that is still visible (active) or just sold. */
export function startConversationError(
  listing: { userId: string; status: string } | undefined,
  buyerId: string,
): StartConversationError | null {
  if (!listing) return 'listing_not_found';
  if (listing.userId === buyerId) return 'own_listing';
  if (listing.status !== 'active' && listing.status !== 'sold') return 'listing_unavailable';
  return null;
}

const SAFE_KEY = /^[A-Za-z0-9][A-Za-z0-9/_.-]*$/;
const UUID_PART = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/** A listing photo as stored in listing_photos.object_key, optionally pointing at one rendition. */
const LISTING_PHOTO_KEY = new RegExp(`^listings/${UUID_PART}/${UUID_PART}(/(1600|960|400)\\.webp)?$`);
const LISTING_PHOTO_PREFIX = new RegExp(`^listings/${UUID_PART}/${UUID_PART}$`);
/** Rendition served when an image message references a listing photo prefix rather than a file. */
export const CHAT_IMAGE_SIZE = 960;

/**
 * Media keys come from the client after a direct upload, so they are checked against what the sender
 * may reference: their own voice notes (layout owned by the media module), listing photos, or chat images.
 */
export function isAllowedMediaKey(type: 'voice' | 'image', key: string, senderId: string): boolean {
  if (key.length > 200 || !SAFE_KEY.test(key) || key.split('/').includes('..')) return false;
  if (type === 'voice') return isVoiceKeyOf(key, senderId);
  return LISTING_PHOTO_KEY.test(key) || (key.startsWith('chat/') && key.length > 5);
}

/** Object path to serve for a stored media key; a listing photo prefix has no object of its own. */
export function mediaObjectPath(key: string): string {
  return LISTING_PHOTO_PREFIX.test(key) ? `${key}/${CHAT_IMAGE_SIZE}.webp` : key;
}

export interface MessagingAccount {
  blockedAt: Date | null;
  deletedAt: Date | null;
}

export type MessagingRestriction = 'account_blocked' | 'user_unavailable';

/** Banned or deleted senders may not write; nobody may write to a banned, deleted or missing account. */
export function messagingRestriction(
  sender: MessagingAccount | undefined,
  recipient: MessagingAccount | undefined,
): MessagingRestriction | null {
  if (!sender || sender.blockedAt || sender.deletedAt) return 'account_blocked';
  if (!recipient || recipient.blockedAt || recipient.deletedAt) return 'user_unavailable';
  return null;
}

/** Short single-line text shown in inbox rows and push notifications. */
export function buildPreview(type: MessageType, body: string | null, max = PREVIEW_MAX): string {
  if (type === 'voice') return VOICE_PREVIEW;
  if (type === 'image') return IMAGE_PREVIEW;
  const line = (body ?? '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(line);
  return chars.length <= max ? line : `${chars.slice(0, max - 1).join('')}…`;
}

/** Typing pings are cosmetic; throttling them per conversation keeps a chatty socket from hammering the DB. */
export const TYPING_MIN_INTERVAL_MS = 2000;

export function shouldForwardTyping(lastForwardedAt: number | undefined, now: number): boolean {
  return lastForwardedAt === undefined || now - lastForwardedAt >= TYPING_MIN_INTERVAL_MS;
}

export interface MessageCursor {
  createdAt: Date;
  id: string;
}

export function encodeCursor(c: MessageCursor): string {
  return Buffer.from(`${c.createdAt.toISOString()}|${c.id}`).toString('base64url');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function decodeCursor(raw: string): MessageCursor | null {
  const [iso, id, extra] = Buffer.from(raw, 'base64url').toString('utf8').split('|');
  if (extra !== undefined || !iso || !id || !UUID.test(id)) return null;
  const createdAt = new Date(iso);
  return Number.isNaN(createdAt.getTime()) ? null : { createdAt, id };
}

/** Socket 'read' event: readerId tells the sender's client that the other side (not itself) read the thread. */
export function readEventPayload(conversationId: string, readerId: string, readAt: Date) {
  return { conversationId, readerId, readAt };
}
