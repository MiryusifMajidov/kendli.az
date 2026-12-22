import { describe, expect, it } from 'vitest';
import { getTableName, type Table } from 'drizzle-orm';
import { fakeDb } from '../testing/fake-db.js';
import { ProfileService } from './profile.service.js';

describe('ProfileService.publicProfile', () => {
  it('never selects or returns the phone number', async () => {
    const profile = { id: 'u1', name: 'Əli', avatarUrl: null, verifiedLevel: 1, memberSince: new Date(), activeListings: 3 };
    const fake = fakeDb([[profile]]);
    const res = await new ProfileService(fake.db).publicProfile('u1');
    expect(res).toEqual(profile);
    const fields = Object.keys(fake.arg(0, 'select') as object);
    expect(fields).not.toContain('phone');
    expect(fields.sort()).toEqual(['activeListings', 'avatarUrl', 'id', 'memberSince', 'name', 'verifiedLevel']);
  });

  it('404s for unknown, deleted or blocked users', async () => {
    await expect(new ProfileService(fakeDb([[]]).db).publicProfile('u1')).rejects.toMatchObject({ status: 404 });
  });
});

describe('ProfileService.remove', () => {
  it('clears personal fields and deletes the rows that belong only to the user', async () => {
    const fake = fakeDb([[{ id: 'u1' }]]);
    await new ProfileService(fake.db).remove('u1');
    expect(fake.arg(0, 'set')).toMatchObject({ phone: null, name: null, avatarUrl: null, deletedAt: expect.any(Date) });
    const deleted = fake.calls.filter((c) => c.method === 'delete').map((c) => getTableName(c.args[0] as Table));
    expect(deleted.sort()).toEqual([
      'likes', 'notification_prefs', 'notifications', 'push_tokens', 'saved_searches', 'saves', 'user_identities',
    ]);
  });

  it('404s without touching anything else when the account is already gone', async () => {
    const fake = fakeDb([[]]);
    await expect(new ProfileService(fake.db).remove('u1')).rejects.toMatchObject({ status: 404 });
    expect(fake.executed()).toBe(1);
  });
});
