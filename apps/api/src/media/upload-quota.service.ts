import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';
import { UPLOAD_QUOTAS, UPLOAD_QUOTA_WINDOW_S, uploadQuotaKey, type UploadKind } from './media.helpers.js';

/**
 * Per-user fixed-window upload quota. Keyed by user rather than IP because rural mobile users
 * often share carrier NAT addresses, so the global per-IP throttler cannot tell them apart.
 */
@Injectable()
export class UploadQuotaService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async take(kind: UploadKind, userId: string): Promise<void> {
    const key = uploadQuotaKey(kind, userId);
    const results = await this.redis.multi().incr(key).expire(key, UPLOAD_QUOTA_WINDOW_S, 'NX').exec();
    const hits = Number(results?.[0]?.[1] ?? 0);
    if (hits > UPLOAD_QUOTAS[kind]) {
      throw new HttpException({ code: 'upload_rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
