import type { Redis } from 'ioredis';

/** Fixed-window counter. Returns false once `limit` hits have been seen in the current window. */
export async function takeRateLimitSlot(redis: Redis, key: string, limit: number, windowS: number): Promise<boolean> {
  const results = await redis.multi().incr(key).expire(key, windowS, 'NX').exec();
  const hits = Number(results?.[0]?.[1] ?? 0);
  return hits <= limit;
}
