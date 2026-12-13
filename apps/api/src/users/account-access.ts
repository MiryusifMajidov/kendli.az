import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Database } from '../database/database.module.js';
import { users } from '../database/schema/index.js';

/** Loads the caller and refuses deleted (404) or blocked (403) accounts before any write on their behalf. */
export async function loadActiveAccount(db: Database, userId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.deletedAt) throw new NotFoundException({ code: 'user_not_found' });
  if (user.blockedAt) throw new ForbiddenException({ code: 'user_blocked' });
  return user;
}
