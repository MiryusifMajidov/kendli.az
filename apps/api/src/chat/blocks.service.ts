import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, or } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { userBlocks, users } from '../database/schema/index.js';

@Injectable()
export class BlocksService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** True when either user has blocked the other; a block silences the thread in both directions. */
  async isBlockedEitherWay(a: string, b: string): Promise<boolean> {
    const [row] = await this.db
      .select({ blockerId: userBlocks.blockerId })
      .from(userBlocks)
      .where(
        or(
          and(eq(userBlocks.blockerId, a), eq(userBlocks.blockedId, b)),
          and(eq(userBlocks.blockerId, b), eq(userBlocks.blockedId, a)),
        ),
      )
      .limit(1);
    return !!row;
  }

  async block(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) throw new BadRequestException({ code: 'cannot_block_self' });
    const [target] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, blockedId), isNull(users.deletedAt)));
    if (!target) throw new NotFoundException({ code: 'user_not_found' });
    await this.db.insert(userBlocks).values({ blockerId, blockedId }).onConflictDoNothing();
    return { blocked: true };
  }

  async unblock(blockerId: string, blockedId: string) {
    await this.db
      .delete(userBlocks)
      .where(and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)));
    return { blocked: false };
  }
}
