import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { searchQueries } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import type { Env } from '../config/env.js';
import { normalizeQuery } from './search.normalize.js';
import { displayQuery, logRejection } from './smart-search.rules.js';

const ONE_HOUR_S = 3_600;

/** Redis key that makes one address count once per query per hour; the address is never stored. */
export function dedupeKey(secret: string, ip: string, folded: string, now: Date): string {
  const hour = Math.floor(now.getTime() / (ONE_HOUR_S * 1000));
  return `sq:${createHash('sha256').update(`${secret}:search:${hour}:${ip}:${folded}`).digest('hex')}`;
}

/**
 * Anonymous popular-search counter behind the "popular" suggestions. Stores only the normalised query,
 * its latest spelling, a count, when it was last seen and how many results it had.
 */
@Injectable()
export class SearchLogService {
  private readonly logger = new Logger(SearchLogService.name);
  private readonly secret: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    config: ConfigService<Env, true>,
  ) {
    this.secret = config.get('JWT_SECRET', { infer: true });
  }

  /** Returns whether the query was counted. Never throws: logging must not break a search. */
  async record(q: string | undefined, ip: string, resultsCount: number, now = new Date()): Promise<boolean> {
    try {
      if (!q || logRejection(q)) return false;
      const folded = normalizeQuery(q).slice(0, 60);
      const display = displayQuery(q);
      const fresh = await this.redis.set(dedupeKey(this.secret, ip || 'unknown', folded, now), '1', 'EX', ONE_HOUR_S, 'NX');
      if (fresh !== 'OK') return false;
      await this.db
        .insert(searchQueries)
        .values({ qFolded: folded, display, count: 1, resultsCount, lastSeen: now })
        .onConflictDoUpdate({
          target: searchQueries.qFolded,
          set: {
            count: sql`${searchQueries.count} + 1`,
            display,
            resultsCount,
            lastSeen: now,
          },
        });
      return true;
    } catch (e) {
      this.logger.warn(`search log failed: ${(e as Error).message}`);
      return false;
    }
  }
}
