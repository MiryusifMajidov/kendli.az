import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { pushTokens } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import { MARKETING_PUSH_DAILY_LIMIT, marketingCapKey, secondsUntilBakuMidnight } from './push-cap.js';
import { PushSender, type PushMessage } from './push/push-sender.js';
import { isMarketing, type NotificationType } from './templates.js';

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly sender: PushSender,
  ) {}

  /** Best effort: push is a nudge on top of the inbox row, so failures are logged and swallowed. */
  async deliver(userId: string, type: NotificationType, message: PushMessage): Promise<void> {
    try {
      const rows = await this.db.select({ token: pushTokens.token }).from(pushTokens).where(eq(pushTokens.userId, userId));
      if (rows.length === 0) return;
      if (isMarketing(type) && !(await this.takeMarketingSlot(userId))) return;

      const results = await Promise.allSettled(rows.map((r) => this.sender.send(r.token, message)));
      const invalid = rows.filter((_, i) => {
        const r = results[i];
        return r.status === 'fulfilled' && r.value === 'invalid_token';
      });
      results.forEach((r) => {
        if (r.status === 'rejected') this.logger.warn(`push failed for user ${userId}: ${String(r.reason)}`);
      });
      if (invalid.length > 0) {
        await this.db.delete(pushTokens).where(inArray(pushTokens.token, invalid.map((r) => r.token)));
      }
    } catch (err) {
      this.logger.error(`push delivery failed for user ${userId}: ${String(err)}`);
    }
  }

  /** Counts one marketing push against today's (Baku time) allowance; false once the cap is reached. */
  private async takeMarketingSlot(userId: string): Promise<boolean> {
    const now = new Date();
    const key = marketingCapKey(userId, now);
    const res = await this.redis.multi().incr(key).expire(key, secondsUntilBakuMidnight(now)).exec();
    const count = Number(res?.[0]?.[1] ?? 0);
    return count > 0 && count <= MARKETING_PUSH_DAILY_LIMIT;
  }
}
