import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, desc, eq, isNull, lte, sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { users, verificationRequests } from '../database/schema/index.js';
import { MediaService } from '../media/media.service.js';
import { loadActiveAccount } from './account-access.js';
import type { SubmitVerificationInput } from './users.dto.js';
import {
  VERIFICATION_MIN_ACCOUNT_AGE_DAYS,
  VERIFICATION_UPLOAD_MAX_AGE_MS,
  isOwnVerificationKey,
  verificationEligibility,
  verificationRefusal,
} from './users.rules.js';

const PG_UNIQUE_VIOLATION = '23505';

/** Drizzle wraps driver errors, so the Postgres code may sit on the error or on its cause. */
function pgErrorCode(err: unknown): string | undefined {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code ?? e?.cause?.code;
}

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly media: MediaService,
  ) {}

  async status(userId: string) {
    const user = await loadActiveAccount(this.db, userId);
    const [latest] = await this.db
      .select({
        id: verificationRequests.id,
        status: verificationRequests.status,
        reason: verificationRequests.reason,
        createdAt: verificationRequests.createdAt,
        decidedAt: verificationRequests.decidedAt,
      })
      .from(verificationRequests)
      .where(eq(verificationRequests.userId, userId))
      .orderBy(desc(verificationRequests.createdAt))
      .limit(1);
    const eligibility = verificationEligibility(user.createdAt, await this.hasUpheldReports(userId), new Date());
    return { verifiedLevel: user.verifiedLevel, latest: latest ?? null, eligibility };
  }

  async submit(userId: string, input: SubmitVerificationInput) {
    if (!isOwnVerificationKey(input.frontKey, userId) || !isOwnVerificationKey(input.selfieKey, userId)) {
      throw new BadRequestException({ code: 'invalid_verification_key' });
    }
    const user = await loadActiveAccount(this.db, userId);
    const [pending] = await this.db
      .select({ id: verificationRequests.id })
      .from(verificationRequests)
      .where(and(eq(verificationRequests.userId, userId), eq(verificationRequests.status, 'pending')))
      .limit(1);
    const refusal = verificationRefusal({
      verifiedLevel: user.verifiedLevel,
      hasPendingRequest: pending !== undefined,
      eligibility: verificationEligibility(user.createdAt, await this.hasUpheldReports(userId), new Date()),
    });
    if (refusal === 'verification_pending' || refusal === 'already_verified') throw new ConflictException({ code: refusal });
    if (refusal) throw new ForbiddenException({ code: refusal });
    await this.assertFreshUploads([input.frontKey, input.selfieKey]);

    try {
      const [created] = await this.db
        .insert(verificationRequests)
        .values({ userId, frontKey: input.frontKey, selfieKey: input.selfieKey })
        .returning({ id: verificationRequests.id, status: verificationRequests.status, createdAt: verificationRequests.createdAt });
      return created;
    } catch (err) {
      // The partial unique index catches a second request racing past the check above.
      if (pgErrorCode(err) === PG_UNIQUE_VIOLATION) {
        throw new ConflictException({ code: 'verification_pending' });
      }
      throw err;
    }
  }

  /** The nightly purge deletes unused uploads after a day, so a request may only point at photos well inside it. */
  private async assertFreshUploads(keys: string[]) {
    const oldest = Date.now() - VERIFICATION_UPLOAD_MAX_AGE_MS;
    const stored = await Promise.all(keys.map((key) => this.media.storedAt(key)));
    if (stored.some((at) => at === null || at.getTime() < oldest)) {
      throw new BadRequestException({ code: 'invalid_verification_key' });
    }
  }

  /** Level 1 = "trusted by time": 30 days on the platform with no upheld report. Level 2 is never touched. */
  @Cron('0 4 * * *', { name: 'users.promote-level-1', timeZone: 'Asia/Baku' })
  async promoteTrustedUsers() {
    const cutoff = new Date(Date.now() - VERIFICATION_MIN_ACCOUNT_AGE_DAYS * 24 * 3600 * 1000);
    const promoted = await this.db
      .update(users)
      .set({ verifiedLevel: 1 })
      .where(
        and(
          eq(users.verifiedLevel, 0),
          lte(users.createdAt, cutoff),
          isNull(users.deletedAt),
          isNull(users.blockedAt),
          sql`not exists (select 1 from reports r where r.target_user_id = ${users.id} and r.status = 'upheld')`,
        ),
      )
      .returning({ id: users.id });
    this.logger.log(`Promoted ${promoted.length} users to verified level 1`);
  }

  private async hasUpheldReports(userId: string): Promise<boolean> {
    // reports is owned by the moderation module; raw SQL keeps this module independent of its schema file.
    const result = await this.db.execute(
      sql`select 1 from reports where target_user_id = ${userId} and status = 'upheld' limit 1`,
    );
    return result.rows.length > 0;
  }
}
