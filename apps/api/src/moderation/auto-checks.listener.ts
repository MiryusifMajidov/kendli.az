import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { and, count, eq, gt, sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { listingFlags, listings } from '../database/schema/index.js';
import { Events, type ListingCreatedEvent } from '../common/events.js';
import type { Env, ModerationMode } from '../config/env.js';
import { FlagCodes, MAX_LISTINGS_PER_DAY } from './moderation.constants.js';
import { bannedWordFlags, createBannedWordMatcher, priceAnomalyFlags, type FlagHit } from './moderation.rules.js';

/**
 * Runs cheap automatic checks on every new listing and leaves flags for the moderator queue. In 'post'
 * moderation mode the listing stays live (moderators see the flags and decide); in 'pre' mode a flagged
 * listing is held back as 'pending'.
 */
@Injectable()
export class AutoChecksListener {
  private readonly logger = new Logger(AutoChecksListener.name);
  private readonly matchBannedWords = createBannedWordMatcher();

  private readonly moderationMode: ModerationMode;

  constructor(@Inject(DB) private readonly db: Database, config: ConfigService<Env, true>) {
    this.moderationMode = config.get('MODERATION_MODE', { infer: true });
  }

  @OnEvent(Events.ListingCreated, { async: true, suppressErrors: true })
  async onListingCreated(event: ListingCreatedEvent) {
    try {
      await this.check(event.listingId);
    } catch (err) {
      this.logger.error(`Auto checks failed for listing ${event.listingId}: ${(err as Error).message}`);
    }
  }

  /** A live listing whose text or price changed is checked again (flags only, no daily-count check). */
  @OnEvent(Events.ListingTextEdited, { async: true, suppressErrors: true })
  async onListingTextEdited(event: ListingCreatedEvent) {
    try {
      await this.check(event.listingId, { rateLimit: false });
    } catch (err) {
      this.logger.error(`Auto checks failed for edited listing ${event.listingId}: ${(err as Error).message}`);
    }
  }

  async check(listingId: string, opts: { rateLimit?: boolean } = {}): Promise<FlagHit[]> {
    const [listing] = await this.db
      .select({
        userId: listings.userId,
        category: listings.category,
        dealType: listings.dealType,
        title: listings.title,
        description: listings.description,
        otherText: listings.otherText,
        unit: listings.unit,
        quantity: listings.quantity,
        priceTotalQ: listings.priceTotalQ,
        priceUnitQ: listings.priceUnitQ,
      })
      .from(listings)
      .where(eq(listings.id, listingId));
    if (!listing) return [];

    const text = [listing.title, listing.description, listing.otherText ?? ''].join('\n');
    const flags: FlagHit[] = [
      ...bannedWordFlags(this.matchBannedWords(text)),
      ...priceAnomalyFlags({ ...listing, quantity: listing.quantity === null ? null : Number(listing.quantity) }),
    ];

    if (opts.rateLimit !== false) {
      const [{ recent }] = await this.db
        .select({ recent: count() })
        .from(listings)
        .where(and(eq(listings.userId, listing.userId), gt(listings.createdAt, sql`now() - interval '24 hours'`)));
      if (recent > MAX_LISTINGS_PER_DAY) {
        flags.push({ code: FlagCodes.TooManyListings, detail: `${recent} listings in 24h` });
      }
    }

    if (flags.length > 0) {
      await this.db
        .insert(listingFlags)
        .values(flags.map((f) => ({ listingId, code: f.code, detail: f.detail })))
        .onConflictDoNothing();
      if (this.moderationMode === 'post') return flags;
      // Pre-moderation: a flagged listing must wait for a moderator even if it was published straight away.
      await this.db
        .update(listings)
        .set({ status: 'pending', updatedAt: new Date() })
        .where(and(eq(listings.id, listingId), eq(listings.status, 'active')));
    }
    return flags;
  }
}
