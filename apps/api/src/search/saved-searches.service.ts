import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, asc, count, desc, eq, gt, inArray, ne, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { REDIS } from '../redis/redis.module.js';
import { listings } from '../database/schema/index.js';
import { savedSearches } from '../database/schema/search.js';
import { Events, type ListingDecisionEvent, type SavedSearchMatchedEvent } from '../common/events.js';
import { SearchFilters, type CreateSavedSearchInput } from './search.dto.js';
import { buildFilterSpec } from './search.rules.js';
import { isVip, whereForSpec } from './search-sql.js';

export const MAX_SAVED_SEARCHES = 20;
const MATCHES_PER_ALERT = 20;
const BATCH_SIZE = 500;
/** Listing activations are remembered this long; longer than any plausible cron outage. */
const ACTIVATION_RETENTION_MS = 3 * 24 * 3600 * 1000;
const ACTIVATED_KEY = 'search:activated';
const CRON_LOCK_KEY = 'search:saved-match:lock';
const CRON_LOCK_TTL_S = 25 * 60;
const RELEASE_LOCK_LUA = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) end return 0";

@Injectable()
export class SavedSearchesService {
  private readonly logger = new Logger(SavedSearchesService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly events: EventEmitter2,
  ) {}

  list(userId: string) {
    return this.db
      .select({ id: savedSearches.id, label: savedSearches.label, query: savedSearches.query, createdAt: savedSearches.createdAt })
      .from(savedSearches)
      .where(eq(savedSearches.userId, userId))
      .orderBy(desc(savedSearches.createdAt));
  }

  create(userId: string, input: CreateSavedSearchInput) {
    return this.db.transaction(async (tx) => {
      // Serialises concurrent creates by the same user so the limit cannot be overshot.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`saved_search:${userId}`}, 0))`);
      const [{ n }] = await tx.select({ n: count() }).from(savedSearches).where(eq(savedSearches.userId, userId));
      if (n >= MAX_SAVED_SEARCHES) throw new ConflictException({ code: 'saved_search_limit', max: MAX_SAVED_SEARCHES });
      const [created] = await tx
        .insert(savedSearches)
        .values({ userId, label: input.label, query: input.query })
        .returning({ id: savedSearches.id, label: savedSearches.label, query: savedSearches.query, createdAt: savedSearches.createdAt });
      return created;
    });
  }

  async remove(userId: string, id: string) {
    const deleted = await this.db
      .delete(savedSearches)
      .where(and(eq(savedSearches.id, id), eq(savedSearches.userId, userId)))
      .returning({ id: savedSearches.id });
    if (!deleted.length) throw new NotFoundException({ code: 'saved_search_not_found' });
  }

  /** Listings carry no activation timestamp, so approvals are recorded here as they happen. */
  @OnEvent(Events.ListingApproved, { async: true })
  async recordActivation(e: ListingDecisionEvent) {
    try {
      await this.redis.zadd(ACTIVATED_KEY, Date.now(), e.listingId);
    } catch (err) {
      this.logger.error(`recording activation of ${e.listingId} failed`, (err as Error).stack);
    }
  }

  @Cron(CronExpression.EVERY_30_MINUTES)
  async notifyMatches() {
    const token = randomUUID();
    try {
      const locked = await this.redis.set(CRON_LOCK_KEY, token, 'EX', CRON_LOCK_TTL_S, 'NX');
      if (!locked) return;
      try {
        await this.matchAll(new Date());
      } finally {
        // Release only our own lock: a run that outlived the TTL must not free another instance's lock.
        await this.redis.eval(RELEASE_LOCK_LUA, 1, CRON_LOCK_KEY, token);
      }
    } catch (err) {
      this.logger.error('saved search matching failed', (err as Error).stack);
    }
  }

  private async matchAll(now: Date) {
    await this.redis.zremrangebyscore(ACTIVATED_KEY, '-inf', now.getTime() - ACTIVATION_RETENTION_MS);
    const raw = await this.redis.zrangebyscore(ACTIVATED_KEY, '-inf', now.getTime(), 'WITHSCORES');
    const activations: { id: string; at: number }[] = [];
    for (let i = 0; i < raw.length; i += 2) activations.push({ id: raw[i], at: Number(raw[i + 1]) });
    if (!activations.length) return;

    let afterId: string | undefined;
    for (;;) {
      const batch = await this.db
        .select()
        .from(savedSearches)
        .where(afterId ? gt(savedSearches.id, afterId) : undefined)
        .orderBy(asc(savedSearches.id))
        .limit(BATCH_SIZE);
      for (const saved of batch) {
        // One failing search must not stall alerts for everyone after it.
        await this.matchOne(saved, activations, now).catch((err: Error) =>
          this.logger.error(`saved search ${saved.id} matching failed`, err.stack),
        );
      }
      if (batch.length < BATCH_SIZE) return;
      afterId = batch.at(-1)!.id;
    }
  }

  private async matchOne(
    saved: typeof savedSearches.$inferSelect,
    activations: { id: string; at: number }[],
    now: Date,
  ) {
    const since = saved.lastNotifiedAt.getTime();
    const candidateIds = activations.filter((a) => a.at > since).map((a) => a.id);
    if (!candidateIds.length) return;

    // Stored queries are re-validated: the filter schema may have tightened since they were saved.
    const parsed = SearchFilters.safeParse(saved.query);
    if (!parsed.success) return;

    const matches = await this.db
      .select({ id: listings.id })
      .from(listings)
      .where(
        and(
          ...whereForSpec(this.db, buildFilterSpec(parsed.data)),
          inArray(listings.id, candidateIds),
          ne(listings.userId, saved.userId),
        ),
      )
      .orderBy(desc(isVip), desc(listings.bumpedAt))
      .limit(MATCHES_PER_ALERT);

    await this.db.update(savedSearches).set({ lastNotifiedAt: now }).where(eq(savedSearches.id, saved.id));
    if (!matches.length) return;
    this.events.emit(Events.SavedSearchMatched, {
      savedSearchId: saved.id,
      userId: saved.userId,
      listingIds: matches.map((m) => m.id),
      label: saved.label,
    } satisfies SavedSearchMatchedEvent);
  }
}
