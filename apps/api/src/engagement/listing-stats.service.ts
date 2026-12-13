import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gte, lt, sql, type AnyColumn } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { listingEvents, listingStatsDaily, listings, saves } from '../database/schema/index.js';
import type { ListingEventType } from './engagement.dto.js';
import { bakuDay, fillDailySeries, lastNDays } from './engagement.logic.js';
import { startOfBakuToday } from './sql-fragments.js';

const SERIES_DAYS = 7;

const countOf = (type: ListingEventType) => sql<number>`count(*) filter (where ${listingEvents.type} = ${type})::int`;
const sumOf = (col: AnyColumn) => sql<number>`coalesce(sum(${col}), 0)::int`;

/**
 * Days before today come from listing_stats_daily; today is counted live from listing_events, so the
 * owner sees fresh numbers without waiting for the hourly roll-up.
 */
@Injectable()
export class ListingStatsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async forOwner(userId: string, listingId: string) {
    const [listing] = await this.db
      .select({ ownerId: listings.userId, viewsCount: listings.viewsCount })
      .from(listings)
      .where(eq(listings.id, listingId));
    if (!listing) throw new NotFoundException({ code: 'listing_not_found' });
    if (listing.ownerId !== userId) throw new ForbiddenException({ code: 'forbidden' });

    const today = bakuDay(new Date());
    const days = lastNDays(today, SERIES_DAYS);

    const [todayCounts, pastTotals, pastDays, saveCounts] = await Promise.all([
      this.db
        .select({
          views: countOf('view'),
          phoneClicks: countOf('phone_click'),
          whatsappClicks: countOf('whatsapp_click'),
          messages: countOf('message_start'),
          shares: countOf('share'),
        })
        .from(listingEvents)
        .where(and(eq(listingEvents.listingId, listingId), gte(listingEvents.createdAt, startOfBakuToday)))
        .then((r) => r[0]),
      this.db
        .select({
          phoneClicks: sumOf(listingStatsDaily.phoneClicks),
          whatsappClicks: sumOf(listingStatsDaily.whatsappClicks),
          messages: sumOf(listingStatsDaily.messages),
        })
        .from(listingStatsDaily)
        .where(and(eq(listingStatsDaily.listingId, listingId), lt(listingStatsDaily.day, today)))
        .then((r) => r[0]),
      this.db
        .select()
        .from(listingStatsDaily)
        .where(
          and(
            eq(listingStatsDaily.listingId, listingId),
            gte(listingStatsDaily.day, days[0]),
            lt(listingStatsDaily.day, today),
          ),
        ),
      this.db
        .select({
          total: sql<number>`count(*)::int`,
          today: sql<number>`count(*) filter (where ${saves.createdAt} >= ${startOfBakuToday})::int`,
        })
        .from(saves)
        .where(eq(saves.listingId, listingId))
        .then((r) => r[0]),
    ]);

    return {
      totals: {
        // views_count is the authoritative, deduplicated counter (it survives raw-event cleanup).
        views: listing.viewsCount,
        phoneClicks: pastTotals.phoneClicks + todayCounts.phoneClicks,
        whatsappClicks: pastTotals.whatsappClicks + todayCounts.whatsappClicks,
        messages: pastTotals.messages + todayCounts.messages,
        saves: saveCounts.total,
      },
      today: {
        views: todayCounts.views,
        phoneClicks: todayCounts.phoneClicks,
        whatsappClicks: todayCounts.whatsappClicks,
        messages: todayCounts.messages,
        saves: saveCounts.today,
      },
      daily: fillDailySeries(days, [...pastDays, { day: today, ...todayCounts }]),
    };
  }
}
