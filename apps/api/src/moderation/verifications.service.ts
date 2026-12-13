import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, asc, eq, gt, isNotNull, lte, type SQL } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { REDIS } from '../redis/redis.module.js';
import { users, verificationRequests } from '../database/schema/index.js';
import { Events, type VerificationDecidedEvent } from '../common/events.js';
import { MediaService } from '../media/media.service.js';
import { PAGE_SIZE, SIGNED_URL_TTL_S, VERIFICATION_IMAGE_RETENTION_DAYS } from './moderation.constants.js';
import type { DecideVerificationInput, VerificationsQueryInput } from './moderation.dto.js';
import { isoMicros, pastCursor } from './keyset.js';
import { decodeCursor, encodeCursor } from './moderation.rules.js';

/** Decided requests up to this time already had their images deleted. */
const PURGED_UNTIL_KEY = 'moderation:verification_images_purged_until';
const PURGE_BATCH = 500;
const DAY_MS = 86_400_000;

@Injectable()
export class VerificationsService {
  private readonly logger = new Logger(VerificationsService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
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
   * ID photos are kept only as long as needed to handle appeals. A Redis watermark remembers how far
   * the purge got, so a missed day is caught up on the next run without rescanning everything.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'purge-verification-images', timeZone: 'Asia/Baku' })
  async purgeOldImages() {
    try {
      await this.purgeBatches();
    } catch (err) {
      this.logger.error(`Verification image purge failed: ${(err as Error).message}`);
    }
  }

  private async purgeBatches() {
    const cutoff = new Date(Date.now() - VERIFICATION_IMAGE_RETENTION_DAYS * DAY_MS);
    let from = new Date(Number((await this.redis.get(PURGED_UNTIL_KEY)) ?? 0));
    let purged = 0;
    for (;;) {
      const batch = await this.db
        .select({
          decidedAt: verificationRequests.decidedAt,
          frontKey: verificationRequests.frontKey,
          selfieKey: verificationRequests.selfieKey,
        })
        .from(verificationRequests)
        .where(and(
          isNotNull(verificationRequests.decidedAt),
          gt(verificationRequests.decidedAt, from),
          lte(verificationRequests.decidedAt, cutoff),
        ))
        .orderBy(asc(verificationRequests.decidedAt))
        .limit(PURGE_BATCH);
      if (batch.length === 0) break;

      await this.media.deleteMany(batch.flatMap((r) => [r.frontKey, r.selfieKey]));
      purged += batch.length;
      from = batch.at(-1)!.decidedAt!;
      await this.redis.set(PURGED_UNTIL_KEY, String(from.getTime()));
      if (batch.length < PURGE_BATCH) break;
    }
    if (purged) this.logger.log(`Deleted images of ${purged} verification request(s)`);
  }
}
