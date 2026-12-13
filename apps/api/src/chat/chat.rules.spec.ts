import {
  TYPING_MIN_INTERVAL_MS, buildPreview, decodeCursor, encodeCursor, isAllowedMediaKey, mediaObjectPath,
  messagingRestriction, otherParticipant, participantRole, shouldForwardTyping, startConversationError,
} from './chat.rules.js';
import { SendMessage } from './chat.dto.js';

const BUYER = '11111111-1111-4111-8111-111111111111';
const SELLER = '22222222-2222-4222-8222-222222222222';
const STRANGER = '33333333-3333-4333-8333-333333333333';
const conv = { buyerId: BUYER, sellerId: SELLER };

describe('participant authorization', () => {
  it('recognises buyer and seller', () => {
    expect(participantRole(conv, BUYER)).toBe('buyer');
    expect(participantRole(conv, SELLER)).toBe('seller');
  });

  it('rejects strangers and missing conversations', () => {
    expect(participantRole(conv, STRANGER)).toBeNull();
    expect(participantRole(undefined, BUYER)).toBeNull();
  });

  it('finds the other participant', () => {
    expect(otherParticipant(conv, BUYER)).toBe(SELLER);
    expect(otherParticipant(conv, SELLER)).toBe(BUYER);
  });
});

describe('startConversationError', () => {
  it('requires an existing listing', () => {
    expect(startConversationError(undefined, BUYER)).toBe('listing_not_found');
  });

  it('forbids messaging your own listing', () => {
    expect(startConversationError({ userId: BUYER, status: 'active' }, BUYER)).toBe('own_listing');
  });

  it('allows active and sold listings only', () => {
    expect(startConversationError({ userId: SELLER, status: 'active' }, BUYER)).toBeNull();
    expect(startConversationError({ userId: SELLER, status: 'sold' }, BUYER)).toBeNull();
    for (const status of ['pending', 'rejected', 'archived']) {
      expect(startConversationError({ userId: SELLER, status }, BUYER)).toBe('listing_unavailable');
    }
  });
});

const FILE_ID = '44444444-4444-4444-8444-444444444444';
const LISTING_PHOTO = `listings/${SELLER}/${FILE_ID}`;

describe('isAllowedMediaKey', () => {
  it('accepts voice notes uploaded by the sender only', () => {
    expect(isAllowedMediaKey('voice', `voice/${BUYER}/${FILE_ID}.ogg`, BUYER)).toBe(true);
    expect(isAllowedMediaKey('voice', `voice/${SELLER}/${FILE_ID}.ogg`, BUYER)).toBe(false);
    expect(isAllowedMediaKey('voice', `voice/${BUYER}/`, BUYER)).toBe(false);
    expect(isAllowedMediaKey('voice', `voice/${BUYER}/abc.exe`, BUYER)).toBe(false);
    expect(isAllowedMediaKey('voice', `chat/${BUYER}/${FILE_ID}.ogg`, BUYER)).toBe(false);
  });

  it('accepts listing photos and chat images', () => {
    expect(isAllowedMediaKey('image', LISTING_PHOTO, BUYER)).toBe(true);
    expect(isAllowedMediaKey('image', `${LISTING_PHOTO}/400.webp`, BUYER)).toBe(true);
    expect(isAllowedMediaKey('image', 'chat/abc.webp', BUYER)).toBe(true);
    expect(isAllowedMediaKey('image', 'listings/abc/def', BUYER)).toBe(false);
    expect(isAllowedMediaKey('image', `${LISTING_PHOTO}/original.jpg`, BUYER)).toBe(false);
    expect(isAllowedMediaKey('image', `private/verification/${BUYER}/x.webp`, BUYER)).toBe(false);
    expect(isAllowedMediaKey('image', 'avatars/abc.webp', BUYER)).toBe(false);
    expect(isAllowedMediaKey('image', 'chat/', BUYER)).toBe(false);
  });

  it('rejects traversal, odd characters and overlong keys', () => {
    expect(isAllowedMediaKey('image', 'chat/../secret', BUYER)).toBe(false);
    expect(isAllowedMediaKey('voice', `voice/${BUYER}/../${SELLER}/x`, BUYER)).toBe(false);
    expect(isAllowedMediaKey('image', 'chat/a b', BUYER)).toBe(false);
    expect(isAllowedMediaKey('image', `chat/${'a'.repeat(200)}`, BUYER)).toBe(false);
  });
});

describe('mediaObjectPath', () => {
  it('points listing photo prefixes at a rendition and leaves files alone', () => {
    expect(mediaObjectPath(LISTING_PHOTO)).toBe(`${LISTING_PHOTO}/960.webp`);
    expect(mediaObjectPath(`${LISTING_PHOTO}/400.webp`)).toBe(`${LISTING_PHOTO}/400.webp`);
    expect(mediaObjectPath(`voice/${BUYER}/${FILE_ID}.ogg`)).toBe(`voice/${BUYER}/${FILE_ID}.ogg`);
  });
});

describe('messagingRestriction', () => {
  const ok = { blockedAt: null, deletedAt: null };
  const at = new Date();

  it('allows two active accounts', () => {
    expect(messagingRestriction(ok, ok)).toBeNull();
  });

  it('stops banned, deleted or missing senders', () => {
    expect(messagingRestriction({ ...ok, blockedAt: at }, ok)).toBe('account_blocked');
    expect(messagingRestriction({ ...ok, deletedAt: at }, ok)).toBe('account_blocked');
    expect(messagingRestriction(undefined, ok)).toBe('account_blocked');
  });

  it('stops messages to banned, deleted or missing recipients', () => {
    expect(messagingRestriction(ok, { ...ok, blockedAt: at })).toBe('user_unavailable');
    expect(messagingRestriction(ok, { ...ok, deletedAt: at })).toBe('user_unavailable');
    expect(messagingRestriction(ok, undefined)).toBe('user_unavailable');
  });
});

describe('shouldForwardTyping', () => {
  it('forwards the first ping and then at most one per interval', () => {
    expect(shouldForwardTyping(undefined, 1000)).toBe(true);
    expect(shouldForwardTyping(1000, 1000 + TYPING_MIN_INTERVAL_MS - 1)).toBe(false);
    expect(shouldForwardTyping(1000, 1000 + TYPING_MIN_INTERVAL_MS)).toBe(true);
  });
});

describe('buildPreview', () => {
  it('uses plain words for media', () => {
    expect(buildPreview('voice', null)).toBe('Səsli mesaj');
    expect(buildPreview('image', null)).toBe('Şəkil');
  });

  it('collapses whitespace in text', () => {
    expect(buildPreview('text', '  Salam,\n\nqiymət   nədir? ')).toBe('Salam, qiymət nədir?');
  });

  it('truncates to 80 characters with an ellipsis', () => {
    const preview = buildPreview('text', 'ə'.repeat(200));
    expect(Array.from(preview)).toHaveLength(80);
    expect(preview.endsWith('…')).toBe(true);
    expect(buildPreview('text', 'a'.repeat(80))).toBe('a'.repeat(80));
  });
});

describe('message cursor', () => {
  it('round-trips', () => {
    const c = { createdAt: new Date('2026-05-01T10:00:00.123Z'), id: BUYER };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });

  it('rejects garbage', () => {
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor(Buffer.from('2026-01-01T00:00:00Z|nope').toString('base64url'))).toBeNull();
    expect(decodeCursor(Buffer.from(`bad-date|${BUYER}`).toString('base64url'))).toBeNull();
  });
});

describe('SendMessage schema', () => {
  it('accepts each message type', () => {
    expect(SendMessage.safeParse({ type: 'text', body: 'Salam' }).success).toBe(true);
    expect(SendMessage.safeParse({ type: 'voice', mediaKey: 'voice/x/y', durationS: 12 }).success).toBe(true);
    expect(SendMessage.safeParse({ type: 'image', mediaKey: 'chat/x' }).success).toBe(true);
  });

  it('enforces limits', () => {
    expect(SendMessage.safeParse({ type: 'text', body: '   ' }).success).toBe(false);
    expect(SendMessage.safeParse({ type: 'text', body: 'a'.repeat(2001) }).success).toBe(false);
    expect(SendMessage.safeParse({ type: 'voice', mediaKey: 'voice/x/y', durationS: 61 }).success).toBe(false);
    expect(SendMessage.safeParse({ type: 'video', mediaKey: 'chat/x' }).success).toBe(false);
  });
});

describe("readEventPayload", () => {
  it('names the reader so the other side can mark its own messages read', async () => {
    const { readEventPayload } = await import('./chat.rules.js');
    const at = new Date('2026-12-14T10:00:00Z');
    expect(readEventPayload('c1', 'u1', at)).toEqual({ conversationId: 'c1', readerId: 'u1', readAt: at });
  });
});
