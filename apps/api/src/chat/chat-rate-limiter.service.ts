import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { takeRateLimitSlot } from '../engagement/rate-limit.js';
import { REDIS } from '../redis/redis.module.js';
import { NEW_CONVERSATIONS_PER_DAY, NEW_CONVERSATIONS_PER_HOUR, RATE_LIMIT_PER_MIN } from './chat.rules.js';

/** Fixed windows per user, shared across API instances through Redis. */
@Injectable()
export class ChatRateLimiter {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async consume(userId: string) {
    const key = `chat:rl:${userId}:${Math.floor(Date.now() / 60_000)}`;
    const results = await this.redis.multi().incr(key).expire(key, 60).exec();
    const [err, count] = results?.[0] ?? [new Error('rate limit transaction aborted'), 0];
    if (err) throw err;
    if ((count as number) > RATE_LIMIT_PER_MIN) {
      throw new HttpException({ code: 'rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  /** Charged only when a new thread is about to be opened, so one account cannot message every seller. */
  async consumeNewConversation(buyerId: string) {
    const key = `chat:new:${buyerId}`;
    const allowed =
      (await takeRateLimitSlot(this.redis, `${key}:h`, NEW_CONVERSATIONS_PER_HOUR, 3600)) &&
      (await takeRateLimitSlot(this.redis, `${key}:d`, NEW_CONVERSATIONS_PER_DAY, 24 * 3600));
    if (!allowed) throw new HttpException({ code: 'conversation_rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
