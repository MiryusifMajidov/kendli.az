import { HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../database/database.module.js';
import { listingEvents, listings, users } from '../database/schema/index.js';
import { bakuDay, viewerHash } from '../engagement/engagement.logic.js';
import { REDIS } from '../redis/redis.module.js';

const REVEALS_PER_HOUR = 30;

/**
 * Reveals a seller's phone only on an explicit tap, so numbers are not printed into every page for
 * scrapers. Each reveal is rate-limited per viewer and counted as a phone_click for the owner's stats.
 */
@Injectable()
export class ContactService {
  private readonly hashSecret: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    config: ConfigService<Env, true>,
  ) {
    this.hashSecret = config.get('JWT_SECRET', { infer: true });
  }

  async reveal(listingId: string, viewer: { userId?: string; ip: string; channel: 'phone' | 'whatsapp' }) {
    const viewerKey = viewer.userId ?? `ip:${viewer.ip}`;
    const rateKey = `contact:reveal:${viewerKey}`;
    const n = await this.redis.incr(rateKey);
    if (n === 1) await this.redis.expire(rateKey, 3600);
    if (n > REVEALS_PER_HOUR) throw new HttpException({ code: 'contact_rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);

    const [row] = await this.db
      .select({ ownerId: listings.userId, phone: users.phone, isDemo: users.isDemo })
      .from(listings)
      .innerJoin(users, eq(users.id, listings.userId))
      .where(and(eq(listings.id, listingId), inArray(listings.status, ['active', 'sold']), isNull(users.deletedAt), isNull(users.blockedAt)));
    if (!row) throw new NotFoundException({ code: 'listing_not_found' });
    // Sample listings have made-up sellers: never hand out a number that may belong to a real person.
    if (row.isDemo) throw new HttpException({ code: 'demo_listing' }, HttpStatus.CONFLICT);
    // Sellers who signed up with Google have no number; buyers reach them by chat.
    if (!row.phone) throw new NotFoundException({ code: 'no_phone' });

    if (row.ownerId !== viewer.userId) {
      await this.db.insert(listingEvents).values({
        listingId,
        type: viewer.channel === 'whatsapp' ? 'whatsapp_click' : 'phone_click',
        viewerHash: viewerHash({ userId: viewer.userId, ip: viewer.ip }, bakuDay(new Date()), this.hashSecret),
      });
    }
    // wa.me expects the number without "+".
    return { phone: row.phone, whatsappUrl: `https://wa.me/${row.phone.replace('+', '')}` };
  }
}
