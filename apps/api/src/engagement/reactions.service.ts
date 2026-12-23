import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { correlated } from '../common/correlated.js';
import { comments, likes, listings, saves } from '../database/schema/index.js';
import { cardPhotoUrl, firstPhotoKey } from '../common/listing-cards.js';
import type { Env } from '../config/env.js';
import type { PageQueryInput } from './engagement.dto.js';
import { decodeCursor, encodeCursor } from './engagement.logic.js';
import { cursorTimestamp } from './sql-fragments.js';

export type ReactionKind = 'like' | 'save';

/** Listing statuses a user can still see in their likes/saves lists. */
const LISTABLE_STATUSES = ['active', 'sold'] as const;

@Injectable()
export class ReactionsService {
  private readonly mediaBase: string;

  constructor(@Inject(DB) private readonly db: Database, config: ConfigService<Env, true>) {
    this.mediaBase = config.get('S3_PUBLIC_BASE', { infer: true }).replace(/\/$/, '');
  }

  /** Idempotent: liking twice or unliking something never liked both succeed. */
  async set(kind: ReactionKind, userId: string, listingId: string, on: boolean) {
    const table = kind === 'like' ? likes : saves;
    if (on) {
      const [listing] = await this.db
        .select({ id: listings.id })
        .from(listings)
        .where(and(eq(listings.id, listingId), eq(listings.status, 'active')));
      if (!listing) throw new NotFoundException({ code: 'listing_not_found' });
      await this.db.insert(table).values({ userId, listingId }).onConflictDoNothing();
    } else {
      await this.db.delete(table).where(and(eq(table.userId, userId), eq(table.listingId, listingId)));
    }
    return kind === 'like' ? { liked: on } : { saved: on };
  }

  async summary(listingId: string, viewerId: string | undefined) {
    const mine = (table: typeof likes | typeof saves) =>
      viewerId
        ? correlated(sql<boolean>`exists(select 1 from ${table} where ${table.listingId} = ${listings.id} and ${table.userId} = ${viewerId})`)
        : sql<boolean>`false`;
    const [row] = await this.db
      .select({
        likes: correlated(sql<number>`(select count(*)::int from ${likes} where ${likes.listingId} = ${listings.id})`),
        saves: correlated(sql<number>`(select count(*)::int from ${saves} where ${saves.listingId} = ${listings.id})`),
        comments: correlated(sql<number>`(select count(*)::int from ${comments} where ${comments.listingId} = ${listings.id} and ${comments.deletedAt} is null)`),
        viewsCount: listings.viewsCount,
        likedByMe: mine(likes),
        savedByMe: mine(saves),
      })
      .from(listings)
      .where(and(eq(listings.id, listingId), this.visibleTo(viewerId)));
    if (!row) throw new NotFoundException({ code: 'listing_not_found' });
    return row;
  }

  /** Non-public listings (pending, rejected, archived) expose their counters only to the owner. */
  private visibleTo(viewerId: string | undefined) {
    const isPublic = inArray(listings.status, [...LISTABLE_STATUSES]);
    return viewerId ? or(isPublic, eq(listings.userId, viewerId))! : isPublic;
  }

  /** The user's liked or saved listings as cards, most recently reacted first. */
  async listMine(kind: ReactionKind, userId: string, page: PageQueryInput) {
    const table = kind === 'like' ? likes : saves;
    const cursor = page.cursor ? decodeCursor(page.cursor) : null;
    const where = [eq(table.userId, userId), inArray(listings.status, [...LISTABLE_STATUSES])];
    if (cursor) {
      const at = sql`${cursor.at}::timestamptz`;
      where.push(or(lt(table.createdAt, at), and(eq(table.createdAt, at), lt(table.listingId, cursor.id)))!);
    }
    const rows = await this.db
      .select({
        id: listings.id,
        category: listings.category,
        dealType: listings.dealType,
        title: listings.title,
        priceTotalQ: listings.priceTotalQ,
        priceUnitQ: listings.priceUnitQ,
        unit: listings.unit,
        quantity: listings.quantity,
        districtId: listings.districtId,
        village: listings.village,
        status: listings.status,
        viewsCount: listings.viewsCount,
        isVip: sql<boolean>`coalesce(${listings.vipUntil} > now(), false)`,
        coverKey: firstPhotoKey,
        reactedAt: table.createdAt,
        cursorAt: cursorTimestamp(table.createdAt),
      })
      .from(table)
      .innerJoin(listings, eq(listings.id, table.listingId))
      .where(and(...where))
      .orderBy(desc(table.createdAt), desc(table.listingId))
      .limit(page.limit + 1);

    const hasMore = rows.length > page.limit;
    const items = rows.slice(0, page.limit);
    const last = items.at(-1);
    return {
      items: items.map(({ coverKey: key, cursorAt: _cursor, ...card }) => {
        const url = cardPhotoUrl(this.mediaBase, key);
        // coverUrl used to be the bare object prefix (not an image); it now carries the same 400 px rendition.
        return { ...card, photoUrl: url, coverUrl: url };
      }),
      nextCursor: hasMore && last ? encodeCursor({ at: last.cursorAt, id: last.id }) : null,
    };
  }
}
