import { describe, expect, it, vi } from 'vitest';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { AuthEvents } from '../auth/auth.events.js';
import { buildPublicUrl } from '../media/media.helpers.js';
import { PUBLIC_BASE, fakeDb } from '../testing/fake-db.js';
import { AdminReportsService } from './admin-reports.service.js';

const make = (results: unknown[]) => {
  const fake = fakeDb(results);
  const emit = vi.fn();
  const del = vi.fn(() => Promise.resolve());
  const media = { publicUrl: (key: string) => buildPublicUrl(PUBLIC_BASE, key) };
  return { fake, emit, del, svc: new AdminReportsService(fake.db, { emit } as never, { del } as never, media as never) };
};

const report = (targetType: string, targetId: string) => ({ id: `r-${targetId}`, targetType, targetId, cursorTs: 'x' });

describe('AdminReportsService.list', () => {
  it('attaches the reported comment or message, and nothing for listings, users and missing rows', async () => {
    const { fake, svc } = make([
      [report('comment', 'c1'), report('message', 'm1'), report('message', 'm2'), report('message', 'm3'), report('listing', 'l1'), report('comment', 'gone')],
      [{ id: 'c1', body: 'Pis söz', listingId: 'l9' }],
      [
        { id: 'm1', type: 'voice', body: null, mediaKey: 'voice/u1/a.m4a' },
        { id: 'm2', type: 'text', body: 'Salam', mediaKey: null },
        { id: 'm3', type: 'image', body: null, mediaKey: 'private/verification/u1/a-front.webp' },
      ],
    ]);
    const res = await svc.list({ status: 'open' });
    expect(res.items.map((i) => i.content)).toEqual([
      { kind: 'comment', text: 'Pis söz', listingId: 'l9' },
      { kind: 'message', messageType: 'voice', text: null, mediaUrl: `${PUBLIC_BASE}/voice/u1/a.m4a` },
      { kind: 'message', messageType: 'text', text: 'Salam', mediaUrl: null },
      { kind: 'message', messageType: 'image', text: null, mediaUrl: null },
      null,
      null,
    ]);
    expect(fake.executed()).toBe(3);
  });

  it('runs no extra query when nothing needs content', async () => {
    const { fake, svc } = make([[report('listing', 'l1')]]);
    await svc.list({ status: 'open' });
    expect(fake.executed()).toBe(1);
  });
});

describe('AdminReportsService decisions', () => {
  it("stores a readable reason in the owner's language when a listing report is upheld", async () => {
    const row = { status: 'open', targetType: 'listing', targetId: 'l1', targetUserId: 'u1', reason: 'wrong_price' };
    const { fake, emit, svc } = make([[row], [{ id: 'r1' }], [{ lang: 'ru' }], [{ userId: 'u1' }]]);
    await svc.decide('r1', 'm1', true);
    expect(fake.arg(3, 'set')).toMatchObject({ status: 'rejected', rejectionReason: 'Неверная цена' });
    expect(emit).toHaveBeenCalledOnce();
  });

  it('forgets the cached account status after blocking and unblocking', async () => {
    const upheld = make([[{ status: 'open', targetType: 'user', targetId: 'u1', reason: 'fraud' }], [{ id: 'r1' }], [{ id: 'u1' }]]);
    await upheld.svc.decide('r1', 'm1', true);
    expect(upheld.del).toHaveBeenCalledWith('auth:status:u1');
    expect(upheld.emit).toHaveBeenCalledWith(AuthEvents.SessionsEnded, { userId: 'u1' });
    for (const blocked of [true, false]) {
      const { del, emit, svc } = make([[{ id: 'a1', role: 'admin', blockedAt: null }, { id: 'u1', role: 'user', blockedAt: null }], []]);
      await svc.setBlocked('u1', 'a1', blocked);
      expect(del).toHaveBeenCalledWith('auth:status:u1');
      expect(emit).toHaveBeenCalledTimes(blocked ? 1 : 0);
    }
  });

  it('refuses to block yourself or another admin', async () => {
    const { fake, svc } = make([[{ id: 'a1', role: 'admin', blockedAt: null }, { id: 'a2', role: 'admin', blockedAt: null }]]);
    await expect(svc.setBlocked('a1', 'a1', true)).rejects.toMatchObject({ status: 409, response: { code: 'cannot_block_self' } });
    await expect(svc.setBlocked('a2', 'a1', true)).rejects.toMatchObject({ status: 409, response: { code: 'cannot_block_admin' } });
    expect(fake.calls.some((c) => c.method === 'update')).toBe(false);
  });

  it('takes a sold listing down too, so marking it sold does not protect it', async () => {
    const row = { status: 'open', targetType: 'listing', targetId: 'l1', targetUserId: 'u1', reason: 'fraud' };
    const { fake, svc } = make([[row], [{ id: 'r1' }], [{ lang: 'az' }], [{ userId: 'u1' }]]);
    await svc.decide('r1', 'm1', true);
    const { params } = new PgDialect().sqlToQuery(fake.arg(3, 'where') as SQL);
    expect(params).toEqual(['l1', 'pending', 'active', 'sold']);
  });
});
