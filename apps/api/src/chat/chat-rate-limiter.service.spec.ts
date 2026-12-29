import { describe, expect, it } from 'vitest';
import { ChatRateLimiter } from './chat-rate-limiter.service.js';
import { NEW_CONVERSATIONS_PER_DAY, NEW_CONVERSATIONS_PER_HOUR } from './chat.rules.js';

/** Counts like Redis; windows never expire on their own. */
function fakeRedis() {
  const counts = new Map<string, number>();
  const redis = {
    multi: () => {
      let hits = 0;
      const tx = {
        incr: (key: string) => (counts.set(key, (hits = (counts.get(key) ?? 0) + 1)), tx),
        expire: () => tx,
        exec: async () => [[null, hits], [null, 1]],
      };
      return tx;
    },
  };
  return { counts, limiter: new ChatRateLimiter(redis as never) };
}

const refused = { status: 429, response: { code: 'conversation_rate_limited' } };

describe('ChatRateLimiter.consumeNewConversation', () => {
  it('limits new threads per hour, separately for each buyer', async () => {
    const { limiter } = fakeRedis();
    for (let i = 0; i < NEW_CONVERSATIONS_PER_HOUR; i++) await limiter.consumeNewConversation('u1');
    await expect(limiter.consumeNewConversation('u1')).rejects.toMatchObject(refused);
    await expect(limiter.consumeNewConversation('u2')).resolves.toBeUndefined();
  });

  it('limits new threads per day', async () => {
    const { counts, limiter } = fakeRedis();
    counts.set('chat:new:u1:d', NEW_CONVERSATIONS_PER_DAY);
    await expect(limiter.consumeNewConversation('u1')).rejects.toMatchObject(refused);
  });
});
