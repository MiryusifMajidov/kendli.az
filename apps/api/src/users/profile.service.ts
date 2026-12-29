import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { AppleTokensService } from '../auth/apple-tokens.service.js';
import { forgetAccountStatus } from '../auth/auth.guard.js';
import { DB, type Database } from '../database/database.module.js';
import { correlated } from '../common/correlated.js';
import { AuthEvents, type SessionsEndedEvent } from '../auth/auth.events.js';
import {
  likes, listings, notificationPrefs, notifications, pushTokens, saves, savedSearches, userIdentities, users, verificationRequests,
} from '../database/schema/index.js';
import { ownedAvatarKey } from '../media/media.helpers.js';
import { MediaService } from '../media/media.service.js';
import { REDIS } from '../redis/redis.module.js';
import { loadActiveAccount } from './account-access.js';
import { nameAllowed } from './name.rules.js';
import type { UpdateProfileInput } from './users.dto.js';
import { maskPhone } from './users.rules.js';

@Injectable()
export class ProfileService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly appleTokens: AppleTokensService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly media: MediaService,
    private readonly events: EventEmitter2,
  ) {}

  async me(userId: string) {
    const [user] = await this.db.select().from(users).where(and(eq(users.id, userId), isNull(users.deletedAt)));
    if (!user) throw new NotFoundException({ code: 'user_not_found' });
    const [counts] = await this.db
      .select({
        activeListings: sql<number>`count(*) filter (where ${listings.status} = 'active')::int`,
        totalViews: sql<number>`coalesce(sum(${listings.viewsCount}), 0)::int`,
      })
      .from(listings)
      .where(eq(listings.userId, userId));
    const [identity] = await this.db
      .select({ email: userIdentities.email })
      .from(userIdentities)
      .where(eq(userIdentities.userId, userId))
      .limit(1);
    return {
      id: user.id,
      phone: user.phone,
      phoneDisplay: user.phone ? maskPhone(user.phone) : null,
      email: identity?.email ?? null,
      name: user.name,
      avatarUrl: user.avatarUrl,
      lang: user.lang,
      fontScale: user.fontScale,
      verifiedLevel: user.verifiedLevel,
      role: user.role,
      blocked: user.blockedAt !== null,
      createdAt: user.createdAt,
      counts: { activeListings: counts?.activeListings ?? 0, totalViews: counts?.totalViews ?? 0 },
    };
  }

  /** The ID check vouches for the name, so a verified user who changes it goes back to level 1 and may verify again. */
  async update(userId: string, input: UpdateProfileInput) {
    const user = await loadActiveAccount(this.db, userId);
    const { name } = input;
    // Staff may use official names.
    if (name !== undefined && user.role === 'user' && !nameAllowed(name)) throw new BadRequestException({ code: 'name_not_allowed' });
    if (Object.keys(input).length > 0) {
      const verifiedLevel = name === undefined
        ? undefined
        : sql`case when ${users.verifiedLevel} >= 2 and ${users.name} is distinct from ${name} then 1 else ${users.verifiedLevel} end`;
      await this.db.update(users).set({ ...input, verifiedLevel }).where(eq(users.id, userId));
    }
    return this.me(userId);
  }

  /**
   * Soft delete: personal fields and the profile photo are removed, public listings are taken down and an open
   * ID check is closed so moderators never review documents of an account that no longer exists. A blocked
   * account cannot be deleted: signing in again would start a fresh, unblocked one.
   */
  async remove(userId: string) {
    const { identities, avatarUrl } = await this.db.transaction(async (tx) => {
      const now = new Date();
      const [user] = await tx
        .select({ avatarUrl: users.avatarUrl, blockedAt: users.blockedAt })
        .from(users)
        .where(and(eq(users.id, userId), isNull(users.deletedAt)))
        .for('update');
      if (!user) throw new NotFoundException({ code: 'user_not_found' });
      if (user.blockedAt) throw new ForbiddenException({ code: 'user_blocked' });
      await tx
        .update(users)
        .set({ deletedAt: now, phone: null, name: null, avatarUrl: null })
        .where(eq(users.id, userId));
      // Forget the Google account and the phone; signing in with them again starts a new, empty account.
      const forgotten = await tx.delete(userIdentities).where(eq(userIdentities.userId, userId)).returning({ refreshToken: userIdentities.refreshToken });
      // Private data nobody else needs. Messages and comments stay for the other side, without a name.
      for (const table of [pushTokens, notificationPrefs, notifications, savedSearches, likes, saves]) {
        await tx.delete(table).where(eq(table.userId, userId));
      }
      await tx
        .update(listings)
        .set({ status: 'archived', updatedAt: now })
        .where(and(eq(listings.userId, userId), inArray(listings.status, ['active', 'pending', 'sold'])));
      await tx
        .update(verificationRequests)
        .set({ status: 'rejected', reason: 'account_deleted', decidedAt: now })
        .where(and(eq(verificationRequests.userId, userId), eq(verificationRequests.status, 'pending')));
      return { identities: forgotten, avatarUrl: user.avatarUrl };
    });
    await forgetAccountStatus(this.redis, userId);
    this.events.emit(AuthEvents.SessionsEnded, { userId } satisfies SessionsEndedEvent);
    const avatar = ownedAvatarKey(this.media.publicBaseUrl, avatarUrl, userId);
    if (avatar) await this.media.deleteMany([avatar]);
    for (const { refreshToken } of identities) if (refreshToken) await this.appleTokens.revoke(refreshToken);
  }

  /** Public seller card. Deleted and blocked sellers look the same as unknown ids. */
  async publicProfile(id: string) {
    const [row] = await this.db
      .select({
        id: users.id,
        name: users.name,
        avatarUrl: users.avatarUrl,
        verifiedLevel: users.verifiedLevel,
        memberSince: users.createdAt,
        activeListings: correlated(sql<number>`(select count(*)::int from ${listings} where ${listings.userId} = ${users.id} and ${listings.status} = 'active')`),
      })
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt), isNull(users.blockedAt)));
    if (!row) throw new NotFoundException({ code: 'user_not_found' });
    return row;
  }
}
