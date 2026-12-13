import { describe, expect, it } from 'vitest';
import type { Redis } from 'ioredis';
import { takeRateLimitSlot } from './rate-limit.js';

/** Minimal in-memory stand-in for the INCR + EXPIRE NX pipeline. */
function fakeRedis() {
  const counters = new Map<string, number>();
  const expiries = new Map<string, number>();
  const redis = {
    multi() {
      const ops: Array<() => [null, number]> = [];
      const chain = {
        incr(key: string) {
          ops.push(() => {
            const next = (counters.get(key) ?? 0) + 1;
            counters.set(key, next);
            return [null, next];
          });
          return chain;
        },
        expire(key: string, seconds: number, mode: 'NX') {
          ops.push(() => {
            if (mode === 'NX' && expiries.has(key)) return [null, 0];
            expiries.set(key, seconds);
            return [null, 1];
          });
          return chain;
        },
        exec: async () => ops.map((op) => op()),
      };
      return chain;
    },
  };
  return { redis: redis as unknown as Redis, expiries };
}

describe('takeRateLimitSlot', () => {
  it('allows exactly `limit` hits per window', async () => {
    const { redis } = fakeRedis();
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await takeRateLimitSlot(redis, 'k', 3, 60));
    expect(results).toEqual([true, true, true, false]);
  });

  it('sets the window expiry only on the first hit', async () => {
    const { redis, expiries } = fakeRedis();
    await takeRateLimitSlot(redis, 'k', 3, 60);
    await takeRateLimitSlot(redis, 'k', 3, 999);
    expect(expiries.get('k')).toBe(60);
  });

  it('counts keys independently', async () => {
    const { redis } = fakeRedis();
    expect(await takeRateLimitSlot(redis, 'a', 1, 60)).toBe(true);
    expect(await takeRateLimitSlot(redis, 'b', 1, 60)).toBe(true);
    expect(await takeRateLimitSlot(redis, 'a', 1, 60)).toBe(false);
  });
});
