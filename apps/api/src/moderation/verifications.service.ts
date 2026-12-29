import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, asc, eq, gt, inArray, isNull, or, type SQL } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { users, verificationRequests } from '../database/schema/index.js';
import { Events, type VerificationDecidedEvent } from '../common/events.js';
import { VERIFICATION_PREFIX } from '../media/media.helpers.js';
import { MediaService, type StoredObject } from '../media/media.service.js';
import {
  PAGE_SIZE, SIGNED_URL_TTL_S, UNUSED_VERIFICATION_IMAGE_AGE_MS, VERIFICATION_IMAGE_RETENTION_DAYS,
} from './moderation.constants.js';
import type { DecideVerificationInput, VerificationsQueryInput } from './moderation.dto.js';
import { isoMicros, pastCursor } from './keyset.js';
import { decodeCursor, encodeCursor } from './moderation.rules.js';

const DAY_MS = 86_400_000;

@Injectable()
export class VerificationsService {
  private readonly logger = new Logger(VerificationsService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly media: MediaService,
    private readonly events: EventEmitter2,
  ) {}

  async list(q: VerificationsQueryInput) {
    const where: SQL[] = [eq(verificationRequests.status, q.status)];
    if (q.cursor) {
      const c = decodeCursor(q.cursor);
      if (!c) throw new BadRequestException({ code: 'cursor_invalid' });
      where.push(pastCursor(verificationRequests.createdAt, verificationRequests.id, c, 'asc'));
    }
    const rows = await this.db
      .select({
        id: verificationRequests.id,
        status: verificationRequests.status,
        reason: verificationRequests.reason,
        frontKey: verificationRequests.frontKey,
        selfieKey: verificationRequests.selfieKey,
        createdAt: verificationRequests.createdAt,
        cursorTs: isoMicros(verificationRequests.createdAt),
        decidedAt: verificationRequests.decidedAt,
        user: { id: users.id, name: users.name, phone: users.phone, verifiedLevel: users.verifiedLevel },
      })
      .from(verificationRequests)
      .innerJoin(users, eq(users.id, verificationRequests.userId))
      .where(and(...where))
      .orderBy(asc(verificationRequests.createdAt), asc(verificationRequests.id))
      .limit(PAGE_SIZE + 1);

    const page = rows.slice(0, PAGE_SIZE);
    const items = await Promise.all(
      page.map(async ({ frontKey, selfieKey, cursorTs: _, ...rest }) => ({
        ...rest,
        frontUrl: await this.media.signedGetUrl(frontKey, SIGNED_URL_TTL_S),
        selfieUrl: await this.media.signedGetUrl(selfieKey, SIGNED_URL_TTL_S),
      })),
    );
    const last = page.at(-1);
    return {
      items,
      nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor({ t: last.cursorTs, id: last.id }) : null,
    };
  }

  async decide(requestId: string, moderatorId: string, input: DecideVerificationInput) {
    const reason = input.reason || null;
    const decided = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(verificationRequests)
        .set({
          status: input.approved ? 'approved' : 'rejected',
          reason,
          decidedAt: new Date(),
          decidedBy: moderatorId,
        })
        .where(and(eq(verificationRequests.id, requestId), eq(verificationRequests.status, 'pending')))
        .returning({ userId: verificationRequests.userId });
      if (row && input.approved) await tx.update(users).set({ verifiedLevel: 2 }).where(eq(users.id, row.userId));
      return row;
    });
    if (!decided) {
      const [exists] = await this.db
        .select({ id: verificationRequests.id })
        .from(verificationRequests)
        .where(eq(verificationRequests.id, requestId));
      throw exists
        ? new ConflictException({ code: 'verification_already_decided' })
        : new NotFoundException({ code: 'verification_not_found' });
    }
    this.events.emit(Events.VerificationDecided, {
      userId: decided.userId, approved: input.approved, reason: reason ?? undefined,
    } satisfies VerificationDecidedEvent);
    return { id: requestId, approved: input.approved };
  }

  /**
   * ID photos are kept only as long as they are needed. The sweep works from the stored files rather than from
   * the requests, so uploads that never became a request and files a failed night left behind are found too.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'purge-verification-images', timeZone: 'Asia/Baku' })
  async purgeOldImages() {
    let purged = 0;
    try {
      for await (const page of this.media.listPages(VERIFICATION_PREFIX)) {
        try {
          purged += await this.purgePage(page);
        } catch (err) {
          // Nothing is remembered between runs, so the next night tries these files again.
          this.logger.error(`Verification image purge failed for a page: ${(err as Error).message}`);
        }
      }
    } catch (err) {
      this.logger.error(`Verification image purge failed: ${(err as Error).message}`);
    }
    if (purged) this.logger.log(`Deleted ${purged} verification image(s)`);
  }

  private async purgePage(page: StoredObject[]): Promise<number> {
    const now = Date.now();
    const old = page
      .filter((o) => o.key.startsWith(VERIFICATION_PREFIX))
      .filter((o) => o.lastModified !== null && now - o.lastModified.getTime() > UNUSED_VERIFICATION_IMAGE_AGE_MS)
      .map((o) => o.key);
    if (old.length === 0) return 0;

    // A file stays while any request that uses it is undecided or was decided within the retention period.
    const cutoff = new Date(now - VERIFICATION_IMAGE_RETENTION_DAYS * DAY_MS);
    const entitled = await this.db
      .select({ frontKey: verificationRequests.frontKey, selfieKey: verificationRequests.selfieKey })
      .from(verificationRequests)
      .where(and(
        or(inArray(verificationRequests.frontKey, old), inArray(verificationRequests.selfieKey, old)),
        or(
          eq(verificationRequests.status, 'pending'),
          isNull(verificationRequests.decidedAt),
          gt(verificationRequests.decidedAt, cutoff),
        ),
      ));
    const keep = new Set(entitled.flatMap((r) => [r.frontKey, r.selfieKey]));
    const unused = old.filter((key) => !keep.has(key));
    await this.media.deleteManyStrict(unused);
    return unused.length;
  }
}
