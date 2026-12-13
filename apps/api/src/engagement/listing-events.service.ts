import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { listingEvents, listings } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import type { Env } from '../config/env.js';
import type { ListingEventType } from './engagement.dto.js';
import { bakuDay, viewerHash, type ViewerIdentity } from './engagement.logic.js';
import { takeRateLimitSlot } from './rate-limit.js';

const VIEW_DEDUPE_S = 30 * 60;
const CLICKS_PER_MINUTE = 20;
/** Generous because mobile carriers put many rural users behind one CGNAT address. */
const ANON_VIEWS_PER_IP_PER_MINUTE = 30;

@Injectable()
export class ListingEventsService {
  private readonly hashSecret: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    config: ConfigService<Env, true>,
  ) {
    this.hashSecret = config.get('JWT_SECRET', { infer: true });
  }

  /** Records an interaction. Dropped events (duplicate view, own view, rate limit) are not errors for the client. */
  async record(listingId: string, type: ListingEventType, viewer: ViewerIdentity): Promise<{ recorded: boolean }> {
    const [listing] = await this.db
      .select({ ownerId: listings.userId })
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.status, 'active')));
    if (!listing) throw new NotFoundException({ code: 'listing_not_found' });

    // Owners poking at their own listing (viewing, testing the call button) would skew their stats.
    if (viewer.userId === listing.ownerId) return { recorded: false };

    const day = bakuDay(new Date());
    const hash = viewerHash(viewer, day, this.hashSecret);

    if (type === 'view') {
      // Anonymous hashes include the user agent, so rotating it would mint "new" viewers; cap per IP.
      if (!viewer.userId) {
        const ipHash = viewerHash({ ip: viewer.ip }, day, this.hashSecret);
        const key = `rl:anon-view:${listingId}:${ipHash}`;
        if (!(await takeRateLimitSlot(this.redis, key, ANON_VIEWS_PER_IP_PER_MINUTE, 60))) return { recorded: false };
      }
      const fresh = await this.redis.set(`view:${listingId}:${hash}`, '1', 'EX', VIEW_DEDUPE_S, 'NX');
      if (fresh !== 'OK') return { recorded: false };
      await this.db.transaction(async (tx) => {
        await tx.insert(listingEvents).values({ listingId, type, viewerHash: hash });
        await tx
          .update(listings)
          .set({ viewsCount: sql`${listings.viewsCount} + 1` })
          .where(eq(listings.id, listingId));
      });
      return { recorded: true };
    }

    if (!(await takeRateLimitSlot(this.redis, `rl:listing-event:${hash}`, CLICKS_PER_MINUTE, 60))) {
      return { recorded: false };
    }
    await this.db.insert(listingEvents).values({ listingId, type, viewerHash: hash });
    return { recorded: true };
  }
}
