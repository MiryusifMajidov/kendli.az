import { JwtService } from '@nestjs/jwt';
import type { Redis } from 'ioredis';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeDb } from '../testing/fake-db.js';
import { AuthGuard } from './auth.guard.js';
import { REFRESH_GRACE_S, TokensService } from './tokens.service.js';

/** The few Redis commands used here, with a clock the test can move. */
class FakeRedis {
  now = 0;
  private readonly data = new Map<string, { value: string; expiresAt: number }>();
  private live(key: string) {
    const e = this.data.get(key);
    return e && e.expiresAt > this.now ? e : undefined;
  }
  async get(key: string) { return this.live(key)?.value ?? null; }
  async set(key: string, value: string, _ex: 'EX', ttl: number) { this.data.set(key, { value, expiresAt: this.now + ttl }); }
  async del(key: string) { return this.data.delete(key) ? 1 : 0; }
  async incr(key: string) {
    const value = Number(this.live(key)?.value ?? 0) + 1;
    this.data.set(key, { value: String(value), expiresAt: Infinity });
    return value;
  }
  values() { return [...this.data.values()].map((e) => e.value); }
  async exists(key: string) { return this.live(key) ? 1 : 0; }
  async expire(key: string, ttl: number, mode: 'LT') {
    expect(mode).toBe('LT');
    const e = this.live(key);
    if (!e || this.now + ttl >= e.expiresAt) return 0;
    e.expiresAt = this.now + ttl;
    return 1;
  }
}

const jwt = { signAsync: async (c: { sub: string }) => `jwt-${c.sub}` } as unknown as JwtService;
const active = [{ blockedAt: null, deletedAt: null }];
const rejected = { status: 401, response: { code: 'refresh_invalid' } };

describe('TokensService.revokeAll', () => {
  const realJwt = new JwtService({ secret: 'test' });
  const setup = () => {
    const redis = new FakeRedis();
    const { db } = fakeDb(Array(20).fill(active));
    const tokens = new TokensService(realJwt, redis as unknown as Redis, db);
    const guard = new AuthGuard(realJwt, db, redis as unknown as Redis);
    const enter = (token: string) => {
      const req = { headers: { authorization: `Bearer ${token}` } };
      return guard.canActivate({ switchToHttp: () => ({ getRequest: () => req }) } as never);
    };
    return { redis, tokens, enter };
  };

  it('ends every session at once, and signing in again works', async () => {
    const { tokens, enter } = setup();
    const [phone, laptop] = [await tokens.issue('u1'), await tokens.issue('u1')];
    const other = await tokens.issue('u2');
    await expect(enter(phone.accessToken)).resolves.toBe(true);
    await tokens.revokeAll('u1');
    for (const s of [phone, laptop]) {
      await expect(enter(s.accessToken)).rejects.toMatchObject({ status: 401, response: { code: 'token_invalid' } });
      await expect(tokens.rotate(s.refreshToken)).rejects.toMatchObject(rejected);
    }
    await expect(enter(other.accessToken)).resolves.toBe(true);
    const again = await tokens.rotate((await tokens.issue('u1')).refreshToken);
    await expect(enter(again.accessToken)).resolves.toBe(true);
  });

  it('keeps the old token format until it is used, so sessions from before stay valid', async () => {
    const { redis, tokens, enter } = setup();
    const { accessToken } = await tokens.issue('u1');
    expect(redis.values()).toEqual(['u1']);
    expect(realJwt.decode(accessToken)).not.toHaveProperty('epoch');
    await expect(enter(realJwt.sign({ sub: 'u1' }))).resolves.toBe(true);
  });
});

describe('TokensService refresh tokens', () => {
  let redis: FakeRedis;
  const service = (dbRows: unknown[][] = Array(20).fill(active)) =>
    new TokensService(jwt, redis as unknown as Redis, fakeDb(dbRows).db);
  beforeEach(() => { redis = new FakeRedis(); });

  it('gives a new pair and keeps the old token working during the grace period', async () => {
    const tokens = service();
    const first = await tokens.issue('u1');
    const second = await tokens.rotate(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    // The reply was lost, or another tab refreshed at the same moment.
    redis.now += REFRESH_GRACE_S - 1;
    await expect(tokens.rotate(first.refreshToken)).resolves.toMatchObject({ accessToken: 'jwt-u1' });
  });

  it('does not extend the grace period when the old token is used again', async () => {
    const tokens = service();
    const first = await tokens.issue('u1');
    await tokens.rotate(first.refreshToken);
    redis.now += REFRESH_GRACE_S - 1;
    await tokens.rotate(first.refreshToken);
    redis.now += 2;
    await expect(tokens.rotate(first.refreshToken)).rejects.toMatchObject(rejected);
  });

  it('keeps the new token working after the old one is gone', async () => {
    const tokens = service();
    const second = await tokens.rotate((await tokens.issue('u1')).refreshToken);
    redis.now += 30 * 24 * 3600;
    await expect(tokens.rotate(second.refreshToken)).resolves.toBeTruthy();
  });

  it('rejects unknown and signed-out tokens at once', async () => {
    const tokens = service();
    await expect(tokens.rotate('x'.repeat(30))).rejects.toMatchObject(rejected);
    const { refreshToken } = await tokens.issue('u1');
    await tokens.revoke(refreshToken);
    await expect(tokens.rotate(refreshToken)).rejects.toMatchObject(rejected);
  });

  it('rejects blocked and deleted accounts', async () => {
    for (const row of [{ blockedAt: new Date(), deletedAt: null }, { blockedAt: null, deletedAt: new Date() }]) {
      redis = new FakeRedis();
      const tokens = service([[row]]);
      const { refreshToken } = await tokens.issue('u1');
      await expect(tokens.rotate(refreshToken)).rejects.toMatchObject(rejected);
    }
  });
});
