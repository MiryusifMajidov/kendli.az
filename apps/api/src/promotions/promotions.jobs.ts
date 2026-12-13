import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { Events, type PromotionExpiringEvent } from '../common/events.js';
import { DB, type Database } from '../database/database.module.js';
import { listings, promotions } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import { AUTO_BUMP_INTERVAL_MS, EXPIRING_NOTICE_MS, needsAutoBump } from './promotions.rules.js';

const EXPIRING_KEY_TTL_S = 3 * 24 * 3600;
const LOCK_KEY = 'promotions:hourly:lock';

@Injectable()
export class PromotionsJobs {
  private readonly logger = new Logger(PromotionsJobs.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly events: EventEmitter2,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async hourly() {
    try {
      // Several API replicas may run the cron; only one should do the work each hour.
      const locked = await this.redis.set(LOCK_KEY, '1', 'EX', 50 * 60, 'NX');
      if (!locked) return;
    } catch (err) {
      this.logger.error('Promotions job could not take its lock', err as Error);
      return;
    }
    const now = new Date();
    // Each step is independent: a failure in one must not skip the others.
    await this.step('auto-bump', () => this.autoBump(now));
    await this.step('expire', () => this.expire(now));
    await this.step('notify-expiring', () => this.notifyExpiring(now));
  }

  private async step(name: string, run: () => Promise<void>) {
    try {
      await run();
    } catch (err) {
      this.logger.error(`Promotions job step ${name} failed`, err as Error);
    }
  }

  private async autoBump(now: Date) {
    const rows = await this.db
      .select({
        id: promotions.id,
        type: promotions.type,
        listingId: promotions.listingId,
        lastAutoBumpAt: promotions.lastAutoBumpAt,
      })
      .from(promotions)
      .innerJoin(listings, eq(listings.id, promotions.listingId))
      .where(
        and(
          eq(promotions.type, 'vip30'),
          eq(promotions.status, 'active'),
          lte(promotions.startsAt, now),
          gt(promotions.endsAt, now),
          eq(listings.status, 'active'),
        ),
      );
    const due = new Date(now.getTime() - AUTO_BUMP_INTERVAL_MS);
    let bumped = 0;
    for (const row of rows.filter((r) => needsAutoBump(r.type, r.lastAutoBumpAt, now))) {
      await this.db.transaction(async (tx) => {
        // Conditional claim so a concurrent run cannot bump the same promotion twice.
        const claimed = await tx
          .update(promotions)
          .set({ lastAutoBumpAt: now })
          .where(
            and(
              eq(promotions.id, row.id),
              or(isNull(promotions.lastAutoBumpAt), lte(promotions.lastAutoBumpAt, due)),
            ),
          )
          .returning({ id: promotions.id });
        if (!claimed.length) return;
        await tx.update(listings).set({ bumpedAt: now }).where(eq(listings.id, row.listingId));
        bumped++;
      });
    }
    if (bumped) this.logger.log(`Auto-bumped ${bumped} VIP listings`);
  }

  private async expire(now: Date) {
    const expired = await this.db
      .update(promotions)
      .set({ status: 'expired' })
      .where(and(eq(promotions.status, 'active'), lte(promotions.endsAt, now)))
      .returning({ id: promotions.id });
    if (expired.length) this.logger.log(`Expired ${expired.length} promotions`);
  }

  private async notifyExpiring(now: Date) {
    const horizon = new Date(now.getTime() + EXPIRING_NOTICE_MS);
    const rows = await this.db
      .select({ id: promotions.id, listingId: promotions.listingId, userId: promotions.userId, endsAt: promotions.endsAt })
      .from(promotions)
      .innerJoin(listings, eq(listings.id, promotions.listingId))
      .where(
        and(
          eq(promotions.status, 'active'),
          gt(promotions.endsAt, now),
          lte(promotions.endsAt, horizon),
          // A renewal reminder for a sold or archived listing is noise.
          eq(listings.status, 'active'),
          // A stacked VIP purchase keeps the listing promoted, so the earlier one is not "expiring".
          sql`not exists (select 1 from promotions p2 where p2.listing_id = ${promotions.listingId}
            and p2.status = 'active' and p2.ends_at > ${promotions.endsAt})`,
        ),
      );
    for (const row of rows) {
      const first = await this.redis.set(`promo:expiring:${row.id}`, '1', 'EX', EXPIRING_KEY_TTL_S, 'NX');
      if (!first) continue;
      const event: PromotionExpiringEvent = {
        promotionId: row.id,
        listingId: row.listingId,
        userId: row.userId,
        endsAt: row.endsAt!.toISOString(),
      };
      this.events.emit(Events.PromotionExpiring, event);
    }
  }
}
