import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { correlated } from '../common/correlated.js';
import type { Role } from '../common/roles.guard.js';
import { DB, type Database } from '../database/database.module.js';
import { listings, messages, reports, userIdentities, users, verificationRequests } from '../database/schema/index.js';
import { isoMicros, pastCursor } from './keyset.js';
import type { AdminUsersQueryInput } from './moderation.dto.js';
import { decodeCursor, encodeCursor, isPromotion, isUuid } from './moderation.rules.js';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

/**
 * Locks the acting admin and the target, always in id order so two admins acting on each other wait instead of
 * deadlocking. The roles guard ran before the lock, so the caller is checked again: of two admins demoting each
 * other at the same moment the second one is no longer an admin here, which keeps at least one admin.
 */
export async function lockAdminAndTarget(tx: Tx, adminId: string, targetId: string) {
  const rows = await tx
    .select({ id: users.id, role: users.role, blockedAt: users.blockedAt })
    .from(users)
    .where(and(inArray(users.id, [adminId, targetId]), isNull(users.deletedAt)))
    .orderBy(asc(users.id))
    .for('update');
  const admin = rows.find((r) => r.id === adminId);
  if (admin?.role !== 'admin' || admin.blockedAt) throw new ForbiddenException({ code: 'forbidden' });
  const target = rows.find((r) => r.id === targetId);
  if (!target) throw new NotFoundException({ code: 'user_not_found' });
  return target;
}

const lastWeek = sql`now() - interval '7 days'`;

@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(@Inject(DB) private readonly db: Database) {}

  async stats() {
    const [[userCounts], [listingCounts], [reportCounts], [verificationCounts], [messageCounts]] = await Promise.all([
      this.db
        .select({
          total: sql<number>`count(*)::int`,
          new7d: sql<number>`(count(*) filter (where ${users.createdAt} >= ${lastWeek}))::int`,
          blocked: sql<number>`(count(*) filter (where ${users.blockedAt} is not null))::int`,
        })
        .from(users)
        .where(isNull(users.deletedAt)),
      this.db
        .select({
          active: sql<number>`(count(*) filter (where ${listings.status} = 'active'))::int`,
          pending: sql<number>`(count(*) filter (where ${listings.status} = 'pending'))::int`,
          new7d: sql<number>`(count(*) filter (where ${listings.createdAt} >= ${lastWeek}))::int`,
        })
        .from(listings),
      this.db.select({ open: sql<number>`count(*)::int` }).from(reports).where(eq(reports.status, 'open')),
      this.db
        .select({ pending: sql<number>`count(*)::int` })
        .from(verificationRequests)
        .where(eq(verificationRequests.status, 'pending')),
      this.db.select({ last7d: sql<number>`count(*)::int` }).from(messages).where(sql`${messages.createdAt} >= ${lastWeek}`),
    ]);
    return {
      users: userCounts!,
      listings: listingCounts!,
      reports: reportCounts!,
      verifications: verificationCounts!,
      messages: messageCounts!,
    };
  }

  /** Newest first. */
  async list(q: AdminUsersQueryInput) {
    const where: (SQL | undefined)[] = [isNull(users.deletedAt)];
    if (q.q) where.push(matchesText(q.q));
    if (q.role) where.push(eq(users.role, q.role));
    if (q.status) where.push(q.status === 'blocked' ? isNotNull(users.blockedAt) : isNull(users.blockedAt));
    if (q.cursor) {
      const c = decodeCursor(q.cursor);
      if (!c) throw new BadRequestException({ code: 'cursor_invalid' });
      where.push(pastCursor(users.createdAt, users.id, c, 'desc'));
    }
    const rows = await this.db
      .select({
        id: users.id,
        name: users.name,
        email: correlated(sql<string | null>`(
          select ${userIdentities.email} from ${userIdentities}
          where ${userIdentities.userId} = ${users.id} and ${userIdentities.email} is not null
          order by ${userIdentities.createdAt} limit 1
        )`),
        avatarUrl: users.avatarUrl,
        role: users.role,
        verifiedLevel: users.verifiedLevel,
        blockedAt: users.blockedAt,
        createdAt: users.createdAt,
        activeListings: correlated(sql<number>`(select count(*)::int from ${listings} where ${listings.userId} = ${users.id} and ${listings.status} = 'active')`),
        // target_user_id of a listing report is the listing's owner.
        openReports: correlated(sql<number>`(
          select count(*)::int from ${reports}
          where ${reports.targetUserId} = ${users.id} and ${reports.status} = 'open' and ${reports.targetType} in ('user', 'listing')
        )`),
        cursorTs: isoMicros(users.createdAt),
      })
      .from(users)
      .where(and(...where))
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(q.limit + 1);
    const items = rows.slice(0, q.limit);
    const last = items.at(-1);
    return {
      items: items.map(({ cursorTs: _, ...i }) => i),
      nextCursor: rows.length > q.limit && last ? encodeCursor({ t: last.cursorTs, id: last.id }) : null,
    };
  }

  /** Takes effect at once: the roles guard reads the role from the database on every request. */
  async setRole(targetId: string, adminId: string, role: Role) {
    if (targetId === adminId) throw new ConflictException({ code: 'cannot_change_own_role' });
    const from = await this.db.transaction(async (tx) => {
      const target = await lockAdminAndTarget(tx, adminId, targetId);
      if (target.blockedAt && isPromotion(target.role, role)) throw new ConflictException({ code: 'user_is_blocked' });
      if (target.role !== role) await tx.update(users).set({ role }).where(eq(users.id, targetId));
      return target.role;
    });
    if (from !== role) this.logger.log(`action=set_role actor=${adminId} target=${targetId} from=${from} to=${role}`);
    return { id: targetId, role };
  }
}

/**
 * Part of the name (folded like the listing search), part of an e-mail, or the exact id. strpos compares
 * literally, so % and _ need no escaping, not even the full-width ones that unaccent would turn into wildcards.
 * Text that folds to nothing (a lone ь or ъ) matches no name; strpos would find '' in every one.
 */
function matchesText(q: string): SQL | undefined {
  return or(
    sql`strpos(public.az_search(${users.name}), nullif(public.az_search(${q}), '')) > 0`,
    sql`exists (
      select 1 from ${userIdentities}
      where ${userIdentities.userId} = ${users.id} and strpos(lower(${userIdentities.email}), ${q.toLowerCase()}) > 0
    )`,
    isUuid(q) ? eq(users.id, q) : undefined,
  );
}
