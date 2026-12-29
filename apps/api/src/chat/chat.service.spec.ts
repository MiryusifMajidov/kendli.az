import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_BASE, fakeConfig, fakeDb } from '../testing/fake-db.js';
import { ChatService } from './chat.service.js';

const inboxRow = {
  id: 'c1', lastMessageAt: new Date('2026-12-10T10:00:00Z'), listingId: 'l1', listingTitle: 'Traktor',
  listingPriceTotalQ: 1_000_000, photoKey: 'listings/l1/p1', otherUserId: 'u2', otherName: 'Vəli',
  otherAvatarUrl: null, otherVerifiedLevel: 1, otherDeletedAt: null, lastType: 'text', lastBody: 'Salam',
  unreadCount: 2, blockedByMe: true, isSeller: false,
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
      isSeller: false,
      unreadCount: 2,
      blockedByMe: true,
    });
  });
  it('404s for a missing thread or a non-participant (the query is scoped to the caller)', async () => {
    await expect(make([[]]).svc.getConversation('u3', 'c1')).rejects.toMatchObject({ status: 404 });
  });
});

describe('ChatService.listConversations', () => {
  const whereSql = (fake: ReturnType<typeof fakeDb>) => new PgDialect().sqlToQuery(fake.arg(0, 'where') as never).sql;

  it('hides threads without messages unless the viewer opened them', async () => {
    const { fake, svc } = make([[]]);
    await svc.listConversations('u1');
    expect(whereSql(fake)).toMatch(/or exists \(select 1 from messages m where m\.conversation_id = "conversations"\."id"\)/);
  });
  it('still opens a single empty thread for either side', async () => {
    const { fake, svc } = make([[inboxRow]]);
    await svc.getConversation('u1', 'c1');
    expect(whereSql(fake)).not.toContain('exists');
  });
});

describe('ChatService.startConversation', () => {
  const conv = { id: 'c1', listingId: 'l1', buyerId: 'u1', sellerId: 'u2', createdAt: new Date(), lastMessageAt: new Date() };
  const accounts = [{ id: 'u1', blockedAt: null, deletedAt: null }, { id: 'u2', blockedAt: null, deletedAt: null }];
  const start = (results: unknown[][], consumeNewConversation = vi.fn(async () => {})) => {
    const fake = fakeDb([[{ userId: 'u2', status: 'active' }], accounts, ...results]);
    const svc = new ChatService(
      fake.db, { isBlockedEitherWay: async () => false } as never, {} as never, { consumeNewConversation } as never,
      { emit: vi.fn() } as never, fakeConfig,
    );
    return { fake, consumeNewConversation, result: svc.startConversation('u1', 'l1') };
  };

  it('returns an existing thread without using up the limit', async () => {
    const { fake, consumeNewConversation, result } = start([[conv]]);
    await expect(result).resolves.toMatchObject({ id: 'c1', isSeller: false });
    expect(consumeNewConversation).not.toHaveBeenCalled();
    expect(fake.calls.some((c) => c.method === 'insert')).toBe(false);
  });
  it('charges a new thread', async () => {
    const { consumeNewConversation, result } = start([[], [], [conv]]);
    await expect(result).resolves.toMatchObject({ id: 'c1' });
    expect(consumeNewConversation).toHaveBeenCalledWith('u1');
  });
  it('creates nothing once the limit is reached', async () => {
    const { fake, result } = start([[]], vi.fn(() => Promise.reject(new Error('limited'))));
    await expect(result).rejects.toThrow('limited');
    expect(fake.calls.some((c) => c.method === 'insert')).toBe(false);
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
