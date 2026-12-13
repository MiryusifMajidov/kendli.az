import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';
import { RATE_LIMIT_PER_MIN } from './chat.rules.js';

/** Fixed one-minute window per sender, shared across API instances through Redis. */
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
}
