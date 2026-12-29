import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_BASE, fakeConfig, fakeDb } from '../testing/fake-db.js';
import { ChatService } from './chat.service.js';

const inboxRow = {
  id: 'c1', lastMessageAt: new Date('2026-12-10T10:00:00Z'), listingId: 'l1', listingTitle: 'Traktor',
  listingPriceTotalQ: 1_000_000, photoKey: 'listings/l1/p1', otherUserId: 'u2', otherName: 'Vəli',
  otherAvatarUrl: null, otherVerifiedLevel: 1, otherDeletedAt: null, lastType: 'text', lastBody: 'Salam',
  unreadCount: 2, blockedByMe: true,
};

const make = (results: unknown[][]) => {
  const fake = fakeDb(results);
  const realtime = { toUsers: vi.fn() };
  const svc = new ChatService(fake.db, {} as never, realtime as never, {} as never, { emit: vi.fn() } as never, fakeConfig);
  return { fake, svc, realtime };
};

describe('ChatService.getConversation', () => {
  it('returns one thread in the inbox item shape', async () => {
    const { svc } = make([[inboxRow]]);
    const [listItem] = await make([[inboxRow]]).svc.listConversations('u1');
    const one = await svc.getConversation('u1', 'c1');
    expect(one).toEqual(listItem);
    expect(one).toMatchObject({
      id: 'c1',
      listing: { id: 'l1', photoUrl: `${PUBLIC_BASE}/listings/l1/p1/400.webp` },
      otherParty: { id: 'u2', name: 'Vəli', deleted: false },
      lastMessage: 'Salam',
      unreadCount: 2,
      blockedByMe: true,
    });
  });
  it('404s for a missing thread or a non-participant (the query is scoped to the caller)', async () => {
    await expect(make([[]]).svc.getConversation('u3', 'c1')).rejects.toMatchObject({ status: 404 });
  });
});

describe('ChatService.markRead', () => {
  it("sends readerId with the socket 'read' event", async () => {
    const { svc, realtime } = make([[{ buyerId: 'u1', sellerId: 'u2' }], [{ id: 'm1' }]]);
    const res = await svc.markRead('u1', 'c1');
    expect(realtime.toUsers).toHaveBeenCalledWith(['u1', 'u2'], 'read', {
      conversationId: 'c1', readerId: 'u1', readAt: res.readAt,
    });
  });
});
