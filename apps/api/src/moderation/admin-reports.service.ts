import {
  BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { AuthEvents, type SessionsEndedEvent } from '../auth/auth.events.js';
import { forgetAccountStatus } from '../auth/auth.guard.js';
import { mediaObjectPath } from '../chat/chat.rules.js';
import { DB, type Database } from '../database/database.module.js';
import { comments, listings, messages, reports, users } from '../database/schema/index.js';
import { Events, type ListingDecisionEvent } from '../common/events.js';
import { isPrivateKey } from '../media/media.helpers.js';
import { MediaService } from '../media/media.service.js';
import { REDIS } from '../redis/redis.module.js';
import { lockAdminAndTarget } from './admin-users.service.js';
import { PAGE_SIZE, REPORT_REASON_LABELS } from './moderation.constants.js';
import type { ReportsQueryInput } from './moderation.dto.js';
import { isoMicros, pastCursor } from './keyset.js';
import { decodeCursor, encodeCursor, upheldAction, type ReportTargetType } from './moderation.rules.js';

/** What was reported, so a moderator can judge it. Only the reported message, never the conversation. */
export type ReportContent =
  | { kind: 'comment'; text: string; listingId: string }
  | { kind: 'message'; messageType: string; text: string | null; mediaUrl: string | null };

@Injectable()
export class AdminReportsService {
  private readonly logger = new Logger(AdminReportsService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly events: EventEmitter2,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly media: MediaService,
  ) {}

  /** Newest first, so fresh complaints are handled while the context is still current. */
  async list(q: ReportsQueryInput) {
    const where: SQL[] = [eq(reports.status, q.status)];
    if (q.cursor) {
      const c = decodeCursor(q.cursor);
      if (!c) throw new BadRequestException({ code: 'cursor_invalid' });
      where.push(pastCursor(reports.createdAt, reports.id, c, 'desc'));
    }
    const rows = await this.db
      .select({
        id: reports.id,
        reporterId: reports.reporterId,
        targetType: reports.targetType,
        targetId: reports.targetId,
        targetUser: { id: users.id, name: users.name, phone: users.phone, blockedAt: users.blockedAt },
        reason: reports.reason,
        note: reports.note,
        status: reports.status,
        createdAt: reports.createdAt,
        cursorTs: isoMicros(reports.createdAt),
        decidedBy: reports.decidedBy,
        decidedAt: reports.decidedAt,
      })
      .from(reports)
      .innerJoin(users, eq(users.id, reports.targetUserId))
      .where(and(...where))
      .orderBy(desc(reports.createdAt), desc(reports.id))
      .limit(PAGE_SIZE + 1);
    const items = rows.slice(0, PAGE_SIZE);
    const last = items.at(-1);
    const content = await this.contentOf(items);
    return {
      items: items.map(({ cursorTs: _, ...i }) => ({ ...i, content: content.get(i.targetId) ?? null })),
      nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor({ t: last.cursorTs, id: last.id }) : null,
    };
  }

  /** Reported comments and messages by target id; listings and users have a page of their own to look at. */
  private async contentOf(items: { targetType: ReportTargetType; targetId: string }[]) {
    const ids = (type: ReportTargetType) => items.filter((i) => i.targetType === type).map((i) => i.targetId);
    const commentIds = ids('comment');
    const messageIds = ids('message');
    const content = new Map<string, ReportContent>();
    if (commentIds.length) {
      const rows = await this.db
        .select({ id: comments.id, body: comments.body, listingId: comments.listingId })
        .from(comments)
        .where(inArray(comments.id, commentIds));
      for (const c of rows) content.set(c.id, { kind: 'comment', text: c.body, listingId: c.listingId });
    }
    if (messageIds.length) {
      const rows = await this.db
        .select({ id: messages.id, type: messages.type, body: messages.body, mediaKey: messages.mediaKey })
        .from(messages)
        .where(inArray(messages.id, messageIds));
      for (const m of rows) {
        const mediaUrl = m.mediaKey && !isPrivateKey(m.mediaKey) ? this.media.publicUrl(mediaObjectPath(m.mediaKey)) : null;
        content.set(m.id, { kind: 'message', messageType: m.type, text: m.body, mediaUrl });
      }
    }
    return content;
  }

  /** Applies the decision to the target and closes every open report about the same target. */
  async decide(reportId: string, moderatorId: string, upheld: boolean) {
    const [report] = await this.db.select().from(reports).where(eq(reports.id, reportId));
    if (!report) throw new NotFoundException({ code: 'report_not_found' });
    if (report.status !== 'open') throw new ConflictException({ code: 'report_already_decided' });

    const action = upheld ? upheldAction(report.targetType) : 'none';
    const now = new Date();
    const result = await this.db.transaction(async (tx) => {
      const closed = await tx
        .update(reports)
        .set({ status: upheld ? 'upheld' : 'dismissed', decidedBy: moderatorId, decidedAt: now })
        .where(and(eq(reports.targetType, report.targetType), eq(reports.targetId, report.targetId), eq(reports.status, 'open')))
        .returning({ id: reports.id });
      if (closed.length === 0) throw new ConflictException({ code: 'report_already_decided' });

      let rejectedListing: { userId: string } | undefined;
      let blockedUser = false;
      switch (action) {
        case 'reject_listing': {
          const [owner] = await tx.select({ lang: users.lang }).from(users).where(eq(users.id, report.targetUserId));
          [rejectedListing] = await tx
            .update(listings)
            .set({
              status: 'rejected',
              rejectionReason: REPORT_REASON_LABELS[report.reason][owner?.lang ?? 'az'],
              updatedAt: now,
            })
            .where(and(eq(listings.id, report.targetId), inArray(listings.status, ['pending', 'active', 'sold'])))
            .returning({ userId: listings.userId });
          break;
        }
        case 'delete_comment':
          await tx.update(comments).set({ deletedAt: now }).where(and(eq(comments.id, report.targetId), isNull(comments.deletedAt)));
          break;
        case 'block_user':
          // Staff accounts are only blocked by an admin through the explicit block endpoint.
          blockedUser = (await tx
            .update(users)
            .set({ blockedAt: now })
            .where(and(eq(users.id, report.targetId), isNull(users.blockedAt), eq(users.role, 'user')))
            .returning({ id: users.id })).length > 0;
          break;
        case 'none':
          break;
      }
      return { closed: closed.length, rejectedListing, blockedUser };
    });

    if (result.blockedUser) {
      this.logger.log(`action=block actor=${moderatorId} target=${report.targetId} report=${reportId}`);
      await this.endAccess(report.targetId);
    }
    if (result.rejectedListing) {
      this.events.emit(Events.ListingRejected, {
        listingId: report.targetId, userId: result.rejectedListing.userId, reason: report.reason,
      } satisfies ListingDecisionEvent);
    }
    return { targetType: report.targetType, targetId: report.targetId, upheld, closedReports: result.closed };
  }

  async setBlocked(targetId: string, adminId: string, blocked: boolean) {
    if (targetId === adminId) throw new ConflictException({ code: 'cannot_block_self' });
    await this.db.transaction(async (tx) => {
      const target = await lockAdminAndTarget(tx, adminId, targetId);
      if (blocked && target.role === 'admin') throw new ConflictException({ code: 'cannot_block_admin' });
      await tx.update(users).set({ blockedAt: blocked ? new Date() : null }).where(eq(users.id, targetId));
    });
    this.logger.log(`action=${blocked ? 'block' : 'unblock'} actor=${adminId} target=${targetId}`);
    if (blocked) await this.endAccess(targetId);
    else await forgetAccountStatus(this.redis, targetId);
    return { id: targetId, blocked };
  }

  /** A block works at once: the cached "ok" status goes and open chat sockets are closed. */
  private async endAccess(userId: string) {
    await forgetAccountStatus(this.redis, userId);
    this.events.emit(AuthEvents.SessionsEnded, { userId } satisfies SessionsEndedEvent);
  }
}
