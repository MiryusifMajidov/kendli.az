import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { listingEvents, listingStatsDaily } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import { BAKU_TZ } from './engagement.logic.js';

const RAW_EVENT_RETENTION_DAYS = 90;

@Injectable()
export class EngagementJobs {
  private readonly logger = new Logger(EngagementJobs.name);

  constructor(@Inject(DB) private readonly db: Database, @Inject(REDIS) private readonly redis: Redis) {}

  /**
   * Recomputes yesterday's and today's Baku-day counters from raw events and overwrites them, so a
   * rerun (or two API instances racing) yields the same rows. Yesterday is included so events from
   * the last hour before midnight are not lost.
   */
  @Cron(CronExpression.EVERY_HOUR, { name: 'engagement.aggregate' })
  async aggregateDailyStats() {
    await this.exclusively('engagement:aggregate', 10 * 60, async () => {
      const e = listingEvents;
      const day = sql`(${e.createdAt} at time zone ${BAKU_TZ})::date`;
      const count = (type: string) => sql`count(*) filter (where ${e.type} = ${type})`;
      const result = await this.db.execute(sql`
        insert into ${listingStatsDaily}
          (listing_id, day, views, phone_clicks, whatsapp_clicks, messages, shares)
        select ${e.listingId}, ${day}, ${count('view')}, ${count('phone_click')}, ${count('whatsapp_click')},
               ${count('message_start')}, ${count('share')}
        from ${e}
        where ${e.createdAt} >= (date_trunc('day', now() at time zone ${BAKU_TZ}) - interval '1 day') at time zone ${BAKU_TZ}
        group by 1, 2
        on conflict (listing_id, day) do update set
          views = excluded.views,
          phone_clicks = excluded.phone_clicks,
          whatsapp_clicks = excluded.whatsapp_clicks,
          messages = excluded.messages,
          shares = excluded.shares
      `);
      this.logger.log(`Aggregated ${result.rowCount ?? 0} listing-day rows`);
    });
  }

  @Cron('30 3 * * *', { name: 'engagement.cleanup', timeZone: BAKU_TZ })
  async deleteOldRawEvents() {
    await this.exclusively('engagement:cleanup', 60 * 60, async () => {
      const result = await this.db.execute(
        sql`delete from ${listingEvents} where ${listingEvents.createdAt} < now() - make_interval(days => ${RAW_EVENT_RETENTION_DAYS})`,
      );
      this.logger.log(`Deleted ${result.rowCount ?? 0} raw listing events`);
    });
  }

  /**
   * Runs the job on one instance per tick. The lock is left to expire rather than released, so an
   * instance whose clock fires a few seconds late does not run the same tick again. Every failure,
   * Redis included, is logged here because a rejected cron callback would go unhandled.
   */
  private async exclusively(lock: string, ttlS: number, job: () => Promise<void>) {
    try {
      if ((await this.redis.set(`lock:${lock}`, '1', 'EX', ttlS, 'NX')) !== 'OK') return;
      await job();
    } catch (err) {
      this.logger.error(`${lock} failed`, err instanceof Error ? err.stack : String(err));
    }
  }
}
