import {
  BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Inject, Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { comments, listings, users } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import { Events, type CommentCreatedEvent } from '../common/events.js';
import type { CreateCommentInput, PageQueryInput } from './engagement.dto.js';
import { decideCommentDeletion, decodeCursor, detectCommentLang, encodeCursor } from './engagement.logic.js';
import { takeRateLimitSlot } from './rate-limit.js';
import { cursorTimestamp } from './sql-fragments.js';

const COMMENTS_PER_MINUTE = 10;
/** Comments stay readable after a listing is sold; pending/rejected/archived listings are not public. */
const COMMENT_VISIBLE_STATUSES = ['active', 'sold'] as const;

@Injectable()
export class CommentsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly events: EventEmitter2,
  ) {}

  async list(listingId: string, page: PageQueryInput) {
    const [listing] = await this.db
      .select({ ownerId: listings.userId })
      .from(listings)
      .where(and(eq(listings.id, listingId), inArray(listings.status, [...COMMENT_VISIBLE_STATUSES])));
    if (!listing) throw new NotFoundException({ code: 'listing_not_found' });

    const cursor = page.cursor ? decodeCursor(page.cursor) : null;
    const where = [eq(comments.listingId, listingId), isNull(comments.deletedAt)];
    if (cursor) {
      const at = sql`${cursor.at}::timestamptz`;
      where.push(or(lt(comments.createdAt, at), and(eq(comments.createdAt, at), lt(comments.id, cursor.id)))!);
    }
    const rows = await this.db
      .select({
        id: comments.id,
        body: comments.body,
        lang: comments.lang,
        parentId: comments.parentId,
        createdAt: comments.createdAt,
        cursorAt: cursorTimestamp(comments.createdAt),
        authorId: users.id,
        authorName: users.name,
        authorAvatarUrl: users.avatarUrl,
        authorVerifiedLevel: users.verifiedLevel,
        authorDeleted: sql<boolean>`${users.deletedAt} is not null`,
      })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(and(...where))
      .orderBy(desc(comments.createdAt), desc(comments.id))
      .limit(page.limit + 1);

    const hasMore = rows.length > page.limit;
    const items = rows.slice(0, page.limit);
    const last = items.at(-1);
    return {
      items: items.map((r) => ({
        id: r.id,
        body: r.body,
        lang: r.lang,
        parentId: r.parentId,
        createdAt: r.createdAt,
        // A deleted account keeps its comments but no longer shows who wrote them.
        author: r.authorDeleted
          ? { id: null, name: null, avatarUrl: null, verifiedLevel: 0, isSeller: false, deleted: true }
          : {
              id: r.authorId,
              name: r.authorName,
              avatarUrl: r.authorAvatarUrl,
              verifiedLevel: r.authorVerifiedLevel,
              isSeller: r.authorId === listing.ownerId,
              deleted: false,
            },
      })),
      nextCursor: hasMore && last ? encodeCursor({ at: last.cursorAt, id: last.id }) : null,
    };
  }

  async create(userId: string, listingId: string, input: CreateCommentInput) {
    if (!(await takeRateLimitSlot(this.redis, `rl:comment:${userId}`, COMMENTS_PER_MINUTE, 60))) {
      throw new HttpException({ code: 'rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    // Access tokens outlive a block or account deletion by up to an hour, so check the row itself.
    const [author] = await this.db
      .select({ blockedAt: users.blockedAt, deletedAt: users.deletedAt })
      .from(users)
      .where(eq(users.id, userId));
    if (!author || author.blockedAt || author.deletedAt) throw new ForbiddenException({ code: 'user_blocked' });

    const [listing] = await this.db
      .select({ ownerId: listings.userId, status: listings.status })
      .from(listings)
      .where(eq(listings.id, listingId));
    if (!listing) throw new NotFoundException({ code: 'listing_not_found' });
    if (listing.status !== 'active') throw new ConflictException({ code: 'listing_not_active' });

    const parentId = input.parentId ? await this.resolveThreadRoot(listingId, input.parentId) : null;

    const [created] = await this.db
      .insert(comments)
      .values({ listingId, userId, body: input.body, lang: detectCommentLang(input.body), parentId })
      .returning({
        id: comments.id,
        body: comments.body,
        lang: comments.lang,
        parentId: comments.parentId,
        createdAt: comments.createdAt,
      });

    this.events.emit(Events.CommentCreated, {
      commentId: created.id,
      listingId,
      listingOwnerId: listing.ownerId,
      authorId: userId,
    } satisfies CommentCreatedEvent);
    return created;
  }

  /** Soft delete; listing owners may remove others' comments on their own listing. */
  async remove(actorId: string, commentId: string) {
    const [row] = await this.db
      .select({ authorId: comments.userId, listingOwnerId: listings.userId })
      .from(comments)
      .innerJoin(listings, eq(listings.id, comments.listingId))
      .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)));
    if (!row) throw new NotFoundException({ code: 'comment_not_found' });

    const decision = decideCommentDeletion(actorId, row.authorId, row.listingOwnerId);
    if (!decision.allowed) throw new ForbiddenException({ code: 'forbidden' });

    await this.db
      .update(comments)
      .set({ deletedAt: new Date(), deletedByOwner: decision.byOwner })
      .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)));
  }

  /** Replies stay one level deep: replying to a reply attaches to that reply's thread root. */
  private async resolveThreadRoot(listingId: string, parentId: string) {
    const [parent] = await this.db
      .select({ id: comments.id, parentId: comments.parentId })
      .from(comments)
      .where(and(eq(comments.id, parentId), eq(comments.listingId, listingId), isNull(comments.deletedAt)));
    if (!parent) throw new BadRequestException({ code: 'parent_invalid' });
    return parent.parentId ?? parent.id;
  }
}
