import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { optionalUserId } from './optional-user.js';

const jwt = new JwtService({ secret: 'x'.repeat(40) });

describe('optionalUserId', () => {
  it('treats a request without a Bearer token as a guest', async () => {
    await expect(optionalUserId(jwt, undefined)).resolves.toBeUndefined();
    await expect(optionalUserId(jwt, 'Bearer ')).resolves.toBeUndefined();
    await expect(optionalUserId(jwt, 'Basic abc')).resolves.toBeUndefined();
  });

  it('returns the user of a valid token', async () => {
    await expect(optionalUserId(jwt, `Bearer ${jwt.sign({ sub: 'u1' })}`)).resolves.toBe('u1');
  });

  it('answers 401 for a token issued before the user signed out everywhere', async () => {
    const redis = { get: async () => '1' } as never;
    await expect(optionalUserId(jwt, `Bearer ${jwt.sign({ sub: 'u1' })}`, redis)).rejects.toMatchObject({ status: 401 });
    await expect(optionalUserId(jwt, `Bearer ${jwt.sign({ sub: 'u1', epoch: 1 })}`, redis)).resolves.toBe('u1');
  });

  it('answers 401 token_invalid for an expired or forged token', async () => {
    const expired = jwt.sign({ sub: 'u1' }, { expiresIn: -10 });
    const forged = new JwtService({ secret: 'y'.repeat(40) }).sign({ sub: 'u1' });
    for (const token of [expired, forged, 'garbage']) {
      await expect(optionalUserId(jwt, `Bearer ${token}`)).rejects.toMatchObject({ status: 401, response: { code: 'token_invalid' } });
    }
  });
});
