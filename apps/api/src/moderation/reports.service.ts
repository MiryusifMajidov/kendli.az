import {
  BadRequestException, ConflictException, HttpException, HttpStatus, Inject, Injectable, NotFoundException,
} from '@nestjs/common';
import { and, countDistinct, eq, inArray, isNull, lte, or } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import {
  comments, conversations, listingFlags, listings, messages, reports, users,
} from '../database/schema/index.js';
import { takeRateLimitSlot } from '../engagement/rate-limit.js';
import { REDIS } from '../redis/redis.module.js';
import {
  AUTO_HIDE_MIN_ACCOUNT_AGE_DAYS, AUTO_HIDE_REPORT_COUNT, FlagCodes, REPORTS_PER_HOUR,
} from './moderation.constants.js';
import type { CreateReportInput } from './moderation.dto.js';
import type { ReportTargetType } from './moderation.rules.js';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class ReportsService {
  constructor(@Inject(DB) private readonly db: Database, @Inject(REDIS) private readonly redis: Redis) {}

  async create(reporterId: string, input: CreateReportInput) {
    const targetUserId = await this.resolveTargetOwner(reporterId, input.targetType, input.targetId);
    if (targetUserId === reporterId) throw new BadRequestException({ code: 'cannot_report_self' });
    if (!(await takeRateLimitSlot(this.redis, `rl:report:${reporterId}`, REPORTS_PER_HOUR, 3600))) {
      throw new HttpException({ code: 'report_rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    return this.db.transaction(async (tx) => {
      // Serialise concurrent reports on one listing so the auto-hide threshold is counted exactly once.
      if (input.targetType === 'listing') {
        await tx.select({ id: listings.id }).from(listings).where(eq(listings.id, input.targetId)).for('update');
      }
      const [created] = await tx
        .insert(reports)
        .values({
          reporterId,
          targetType: input.targetType,
          targetId: input.targetId,
          targetUserId,
          reason: input.reason,
          note: input.note || null,
        })
        .onConflictDoNothing()
        .returning({ id: reports.id });
      if (!created) throw new ConflictException({ code: 'already_reported' });

      const hidden = input.targetType === 'listing' ? await this.autoHideIfNeeded(tx, input.targetId) : false;
      return { id: created.id, hidden };
    });
  }

  /** Finds who is responsible for the target and checks that the reporter can actually see it. */
  private async resolveTargetOwner(reporterId: string, type: ReportTargetType, id: string): Promise<string> {
    switch (type) {
      case 'listing': {
        // Pending stays reportable because a listing hidden by earlier reports is pending again.
        const [row] = await this.db
          .select({ ownerId: listings.userId })
          .from(listings)
          .where(and(eq(listings.id, id), inArray(listings.status, ['active', 'sold', 'pending'])));
        return this.found(row?.ownerId);
      }
      case 'comment': {
        const [row] = await this.db
          .select({ ownerId: comments.userId })
          .from(comments)
          .where(and(eq(comments.id, id), isNull(comments.deletedAt)));
        return this.found(row?.ownerId);
      }
      case 'user': {
        const [row] = await this.db.select({ id: users.id }).from(users).where(and(eq(users.id, id), isNull(users.deletedAt)));
        return this.found(row?.id);
      }
      case 'message': {
        // Only a participant of the conversation may report a message from it.
        const [row] = await this.db
          .select({ ownerId: messages.senderId })
          .from(messages)
          .innerJoin(conversations, eq(conversations.id, messages.conversationId))
          .where(
            and(
              eq(messages.id, id),
              or(eq(conversations.buyerId, reporterId), eq(conversations.sellerId, reporterId)),
            ),
          );
        return this.found(row?.ownerId);
      }
    }
  }

  private found(ownerId: string | undefined): string {
    if (!ownerId) throw new NotFoundException({ code: 'target_not_found' });
    return ownerId;
  }

  /**
   * Only established, usable accounts count, so a few accounts made for the purpose cannot take a listing down.
   * Reports from the others still reach the moderators.
   */
  private async autoHideIfNeeded(tx: Tx, listingId: string): Promise<boolean> {
    const createdBefore = new Date(Date.now() - AUTO_HIDE_MIN_ACCOUNT_AGE_DAYS * 24 * 3600 * 1000);
    const [{ reporters }] = await tx
      .select({ reporters: countDistinct(reports.reporterId) })
      .from(reports)
      .innerJoin(users, eq(users.id, reports.reporterId))
      .where(
        and(
          eq(reports.targetType, 'listing'),
          eq(reports.targetId, listingId),
          eq(reports.status, 'open'),
          lte(users.createdAt, createdBefore),
          isNull(users.blockedAt),
          isNull(users.deletedAt),
        ),
      );
    if (reporters < AUTO_HIDE_REPORT_COUNT) return false;

    const hidden = await tx
      .update(listings)
      .set({ status: 'pending', updatedAt: new Date() })
      .where(and(eq(listings.id, listingId), eq(listings.status, 'active')))
      .returning({ id: listings.id });
    if (hidden.length === 0) return false;
    await tx
      .insert(listingFlags)
      .values({ listingId, code: FlagCodes.AutoHiddenReports, detail: `${reporters} open reports` })
      .onConflictDoUpdate({
        target: [listingFlags.listingId, listingFlags.code],
        set: { detail: `${reporters} open reports`, createdAt: new Date() },
      });
    return true;
  }
}
