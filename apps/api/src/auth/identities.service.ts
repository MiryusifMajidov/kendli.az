import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { userIdentities, users } from '../database/schema/index.js';

class AlreadyLinked extends Error {}

/** Finds or creates the user behind a Google or Apple account. */
@Injectable()
export class IdentitiesService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async signIn(provider: 'google' | 'apple', account: { subject: string; email: string | null }): Promise<{ userId: string; isNewUser: boolean }> {
    const existing = await this.find(provider, account.subject);
    if (existing) return existing;
    try {
      const userId = await this.db.transaction(async (tx) => {
        const [user] = await tx.insert(users).values({}).returning({ id: users.id });
        const linked = await tx
          .insert(userIdentities)
          .values({ provider, subject: account.subject, email: account.email, userId: user!.id })
          .onConflictDoNothing()
          .returning({ userId: userIdentities.userId });
        // A second tap won the race: roll the extra user back and use the first one.
        if (linked.length === 0) throw new AlreadyLinked();
        return user!.id;
      });
      return { userId, isNewUser: true };
    } catch (e) {
      if (!(e instanceof AlreadyLinked)) throw e;
      return (await this.find(provider, account.subject))!;
    }
  }

  /** Remembered so that deleting the account can revoke it. */
  async keepRefreshToken(provider: 'apple', subject: string, refreshToken: string): Promise<void> {
    await this.db
      .update(userIdentities)
      .set({ refreshToken })
      .where(and(eq(userIdentities.provider, provider), eq(userIdentities.subject, subject)));
  }

  private async find(provider: 'google' | 'apple', subject: string) {
    const [row] = await this.db
      .select({ userId: users.id, blockedAt: users.blockedAt })
      .from(userIdentities)
      .innerJoin(users, eq(users.id, userIdentities.userId))
      .where(and(eq(userIdentities.provider, provider), eq(userIdentities.subject, subject)));
    if (row?.blockedAt) throw new ForbiddenException({ code: 'account_blocked' });
    return row ? { userId: row.userId, isNewUser: false } : null;
  }
}
