import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';
import { UPLOAD_QUOTA_WINDOW_S, uploadQuotaCost, uploadQuotaExceeded, uploadQuotaKey, type UploadKind } from './media.helpers.js';

/**
 * Per-user fixed-window upload quota. Keyed by user rather than IP because rural mobile users
 * often share carrier NAT addresses, so the global per-IP throttler cannot tell them apart.
 */
@Injectable()
export class UploadQuotaService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** fileCount matters for listing photos only, whose quota counts photos rather than requests. */
  async take(kind: UploadKind, userId: string, fileCount = 1): Promise<void> {
    const key = uploadQuotaKey(kind, userId);
    const cost = uploadQuotaCost(kind, fileCount);
    const results = await this.redis.multi().incrby(key, cost).expire(key, UPLOAD_QUOTA_WINDOW_S, 'NX').exec();
    const used = Number(results?.[0]?.[1] ?? 0);
    if (uploadQuotaExceeded(kind, used)) {
      // A refused batch does not use up the allowance, so a smaller retry can still fit.
      await this.redis.decrby(key, cost);
      throw new HttpException({ code: 'upload_rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
