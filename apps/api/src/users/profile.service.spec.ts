import { describe, expect, it } from 'vitest';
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
