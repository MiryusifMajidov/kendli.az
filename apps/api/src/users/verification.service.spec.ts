import { describe, expect, it } from 'vitest';
import { fakeDb } from '../testing/fake-db.js';
import { VerificationService } from './verification.service.js';

const HOUR = 3_600_000;
const input = { frontKey: 'private/verification/u1/a-front.webp', selfieKey: 'private/verification/u1/a-selfie.webp' };

const submit = (selfieAgeHours: number | null) => {
  const user = { id: 'u1', verifiedLevel: 1, createdAt: new Date(0), deletedAt: null, blockedAt: null };
  const fake = fakeDb([[user], [], { rows: [] }, [{ id: 'v1', status: 'pending' }]]);
  const age = (h: number | null) => (h === null ? null : new Date(Date.now() - h * HOUR));
  const storedAt = (key: string) => Promise.resolve(age(key === input.selfieKey ? selfieAgeHours : 0));
  return new VerificationService(fake.db, { storedAt } as never).submit('u1', input);
};

describe('VerificationService.submit', () => {
  it('accepts photos that were just uploaded', async () => {
    await expect(submit(0)).resolves.toMatchObject({ id: 'v1' });
  });

  it('refuses photos the nightly purge deleted or is about to delete', async () => {
    for (const age of [null, 23.5]) {
      await expect(submit(age)).rejects.toMatchObject({ response: { code: 'invalid_verification_key' } });
    }
  });
});
