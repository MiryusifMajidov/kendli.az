import { describe, expect, it, vi } from 'vitest';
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
    const upheld = make([[{ status: 'open', targetType: 'user', targetId: 'u1', reason: 'fraud' }], [{ id: 'r1' }], []]);
    await upheld.svc.decide('r1', 'm1', true);
    expect(upheld.del).toHaveBeenCalledWith('auth:status:u1');
    for (const blocked of [true, false]) {
      const { del, svc } = make([[{ role: 'user' }], []]);
      await svc.setBlocked('u1', 'a1', blocked);
      expect(del).toHaveBeenCalledWith('auth:status:u1');
    }
  });
});
