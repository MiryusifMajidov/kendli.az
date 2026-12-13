import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, desc, eq, isNull, or, type SQL } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { comments, listings, reports, users } from '../database/schema/index.js';
import { Events, type ListingDecisionEvent } from '../common/events.js';
import { PAGE_SIZE } from './moderation.constants.js';
import type { ReportsQueryInput } from './moderation.dto.js';
import { isoMicros, pastCursor } from './keyset.js';
import { decodeCursor, encodeCursor, upheldAction } from './moderation.rules.js';

@Injectable()
export class AdminReportsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly events: EventEmitter2,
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
    return {
      items: items.map(({ cursorTs: _, ...i }) => i),
      nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor({ t: last.cursorTs, id: last.id }) : null,
    };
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
      switch (action) {
        case 'reject_listing':
          [rejectedListing] = await tx
            .update(listings)
            .set({ status: 'rejected', updatedAt: now })
            .where(and(eq(listings.id, report.targetId), or(eq(listings.status, 'pending'), eq(listings.status, 'active'))))
            .returning({ userId: listings.userId });
          break;
        case 'delete_comment':
          await tx.update(comments).set({ deletedAt: now }).where(and(eq(comments.id, report.targetId), isNull(comments.deletedAt)));
          break;
        case 'block_user':
          // Staff accounts are only blocked by an admin through the explicit block endpoint.
          await tx.update(users).set({ blockedAt: now }).where(and(eq(users.id, report.targetId), isNull(users.blockedAt), eq(users.role, 'user')));
          break;
        case 'none':
          break;
      }
      return { closed: closed.length, rejectedListing };
    });

    if (result.rejectedListing) {
      this.events.emit(Events.ListingRejected, {
        listingId: report.targetId, userId: result.rejectedListing.userId, reason: report.reason,
      } satisfies ListingDecisionEvent);
    }
    return { targetType: report.targetType, targetId: report.targetId, upheld, closedReports: result.closed };
  }

  async setBlocked(targetId: string, adminId: string, blocked: boolean) {
    if (targetId === adminId) throw new BadRequestException({ code: 'cannot_block_self' });
    const [target] = await this.db.select({ role: users.role }).from(users).where(eq(users.id, targetId));
    if (!target) throw new NotFoundException({ code: 'user_not_found' });
    if (target.role === 'admin') throw new ForbiddenException({ code: 'cannot_block_admin' });
    await this.db.update(users).set({ blockedAt: blocked ? new Date() : null }).where(eq(users.id, targetId));
    return { id: targetId, blocked };
  }
}
