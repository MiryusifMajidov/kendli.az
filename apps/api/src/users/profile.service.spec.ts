import { describe, expect, it, vi } from 'vitest';
import type { AppleTokensService } from '../auth/apple-tokens.service.js';
import { getTableName, type SQL, type Table } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { AuthEvents } from '../auth/auth.events.js';
import { PUBLIC_BASE, fakeDb } from '../testing/fake-db.js';
import { ProfileService } from './profile.service.js';

const revoke = vi.fn(() => Promise.resolve());
const apple = { revoke } as unknown as AppleTokensService;

const make = (results: unknown[]) => {
  const fake = fakeDb(results);
  const del = vi.fn(() => Promise.resolve());
  const deleteMany = vi.fn(() => Promise.resolve());
  const emit = vi.fn();
  const svc = new ProfileService(fake.db, apple, { del } as never, { deleteMany, publicBaseUrl: PUBLIC_BASE } as never, { emit } as never);
  return { fake, del, deleteMany, emit, svc };
};

describe('ProfileService.publicProfile', () => {
  it('never selects or returns the phone number', async () => {
    const profile = { id: 'u1', name: 'Əli', avatarUrl: null, verifiedLevel: 1, memberSince: new Date(), activeListings: 3 };
    const { fake, svc } = make([[profile]]);
    const res = await svc.publicProfile('u1');
    expect(res).toEqual(profile);
    const fields = Object.keys(fake.arg(0, 'select') as object);
    expect(fields).not.toContain('phone');
    expect(fields.sort()).toEqual(['activeListings', 'avatarUrl', 'id', 'memberSince', 'name', 'verifiedLevel']);
  });

  it('404s for unknown, deleted or blocked users', async () => {
    await expect(make([[]]).svc.publicProfile('u1')).rejects.toMatchObject({ status: 404 });
  });
});

describe('ProfileService.update', () => {
  const account = { id: 'u1', role: 'user', deletedAt: null, blockedAt: null };

  it('takes the ID check back when a verified user changes the name', async () => {
    const { fake, svc } = make([[account], [], [account]]);
    await svc.update('u1', { name: 'Yeni ad' });
    const set = fake.arg(1, 'set') as { name: string; verifiedLevel: SQL };
    expect(set.name).toBe('Yeni ad');
    expect(new PgDialect().sqlToQuery(set.verifiedLevel)).toMatchObject({
      sql: 'case when "users"."verified_level" >= 2 and "users"."name" is distinct from $1 then 1 else "users"."verified_level" end',
      params: ['Yeni ad'],
    });
  });

  it('leaves the level alone when only settings change', async () => {
    const { fake, svc } = make([[account], [], [account]]);
    await svc.update('u1', { lang: 'ru' });
    expect(fake.arg(1, 'set')).toEqual({ lang: 'ru', verifiedLevel: undefined });
  });

  it('refuses reserved names, except for staff', async () => {
    const { fake, svc } = make([[account]]);
    await expect(svc.update('u1', { name: 'siftə.az Dəstək' })).rejects.toMatchObject({ status: 400, response: { code: 'name_not_allowed' } });
    expect(fake.executed()).toBe(1);
    const staff = { ...account, role: 'moderator' };
    await expect(make([[staff], [], [staff]]).svc.update('u1', { name: 'siftə.az Dəstək' })).resolves.toBeTruthy();
  });
});

describe('ProfileService.remove', () => {
  it('clears personal fields and deletes the rows that belong only to the user', async () => {
    const avatarUrl = `${PUBLIC_BASE}/avatars/u1/a.webp`;
    const { fake, del, deleteMany, emit, svc } = make([
      [{ avatarUrl, blockedAt: null }], [], [{ refreshToken: 'apple-1' }, { refreshToken: null }],
    ]);
    await svc.remove('u1');
    expect(fake.arg(1, 'set')).toMatchObject({ phone: null, name: null, avatarUrl: null, deletedAt: expect.any(Date) });
    expect(deleteMany.mock.calls).toEqual([[['avatars/u1/a.webp']]]);
    expect(del).toHaveBeenCalledWith('auth:status:u1');
    expect(emit).toHaveBeenCalledWith(AuthEvents.SessionsEnded, { userId: 'u1' });
    expect(revoke.mock.calls).toEqual([['apple-1']]);
    const deleted = fake.calls.filter((c) => c.method === 'delete').map((c) => getTableName(c.args[0] as Table));
    expect(deleted.sort()).toEqual([
      'likes', 'notification_prefs', 'notifications', 'push_tokens', 'saved_searches', 'saves', 'user_identities',
    ]);
  });

  it('404s without touching anything else when the account is already gone', async () => {
    const { fake, svc } = make([[]]);
    await expect(svc.remove('u1')).rejects.toMatchObject({ status: 404 });
    expect(fake.executed()).toBe(1);
  });

  it('refuses a blocked account, so a block cannot be escaped by starting over', async () => {
    const { fake, deleteMany, svc } = make([[{ avatarUrl: null, blockedAt: new Date() }]]);
    await expect(svc.remove('u1')).rejects.toMatchObject({ response: { code: 'user_blocked' } });
    expect(fake.executed()).toBe(1);
    expect(deleteMany).not.toHaveBeenCalled();
  });
});
