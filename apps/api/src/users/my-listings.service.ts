import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, desc, eq, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { Events, type ListingPriceDroppedEvent } from '../common/events.js';
import { DB, type Database } from '../database/database.module.js';
import { listings, users } from '../database/schema/index.js';
import { loadActiveAccount } from './account-access.js';
import type { EditListingInput, MyListingsQueryInput, PageQueryInput } from './users.dto.js';
import { decodeCursor, encodeCursor, markSoldDecision, planListingEdit } from './users.rules.js';

const listingColumns = {
  id: listings.id,
  category: listings.category,
  dealType: listings.dealType,
  title: listings.title,
  status: listings.status,
  priceTotalQ: listings.priceTotalQ,
  priceUnitQ: listings.priceUnitQ,
  unit: listings.unit,
  quantity: listings.quantity,
  village: listings.village,
  districtId: listings.districtId,
  viewsCount: listings.viewsCount,
  vipUntil: listings.vipUntil,
  createdAt: listings.createdAt,
  updatedAt: listings.updatedAt,
};

const createdAtMs = sql`date_trunc('milliseconds', ${listings.createdAt})`;

@Injectable()
export class MyListingsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly events: EventEmitter2,
  ) {}

  /** Every listing the caller owns, in any status, newest first. */
  listMine(userId: string, q: MyListingsQueryInput) {
    const where: SQL[] = [eq(listings.userId, userId)];
    if (q.status) where.push(eq(listings.status, q.status));
    return this.page(where, q);
  }

  /** A seller's live listings for their public profile. */
  async listPublic(sellerId: string, q: PageQueryInput) {
    const [seller] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, sellerId), isNull(users.deletedAt), isNull(users.blockedAt)));
    if (!seller) throw new NotFoundException({ code: 'user_not_found' });
    const page = await this.page([eq(listings.userId, sellerId), eq(listings.status, 'active')], q);
    return {
      ...page,
      items: page.items.map(({ status: _s, updatedAt: _u, vipUntil, ...rest }) => ({
        ...rest,
        isVip: vipUntil !== null && vipUntil > new Date(),
      })),
    };
  }

  async edit(userId: string, listingId: string, input: EditListingInput) {
    await loadActiveAccount(this.db, userId);
    const { priceMode, amountQ, quantity, ...rest } = input;
    const price = priceMode && amountQ !== undefined && quantity !== undefined ? { mode: priceMode, amountQ, quantity } : undefined;

    const priceDrop = await this.db.transaction(async (tx) => {
      // Row lock so two concurrent edits cannot both read the old price and double-emit a drop.
      const [current] = await tx
        .select({
          status: listings.status,
          title: listings.title,
          description: listings.description,
          priceTotalQ: listings.priceTotalQ,
        })
        .from(listings)
        .where(and(eq(listings.id, listingId), eq(listings.userId, userId)))
        .for('update');
      if (!current) throw new NotFoundException({ code: 'listing_not_found' });

      const plan = planListingEdit(current, { ...rest, price });
      if (!plan.ok) {
        if (plan.code !== 'invalid_price') throw new ConflictException({ code: plan.code });
        throw new UnprocessableEntityException({ code: plan.code });
      }
      await tx
        .update(listings)
        .set({ ...plan.patch, updatedAt: new Date() })
        .where(eq(listings.id, listingId));
      return plan.priceDrop;
    });

    if (priceDrop) {
      this.events.emit(Events.ListingPriceDropped, { listingId, ...priceDrop } satisfies ListingPriceDroppedEvent);
    }
    return this.ownedListing(userId, listingId);
  }

  async markSold(userId: string, listingId: string) {
    await loadActiveAccount(this.db, userId);
    await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select({ status: listings.status })
        .from(listings)
        .where(and(eq(listings.id, listingId), eq(listings.userId, userId)))
        .for('update');
      if (!current) throw new NotFoundException({ code: 'listing_not_found' });
      const decision = markSoldDecision(current.status);
      if (decision === 'noop') return;
      if (decision !== 'update') throw new ConflictException({ code: decision });
      await tx.update(listings).set({ status: 'sold', updatedAt: new Date() }).where(eq(listings.id, listingId));
    });
    return this.ownedListing(userId, listingId);
  }

  /** Soft delete by the owner. Idempotent: archiving an archived listing succeeds. */
  async archive(userId: string, listingId: string) {
    const [owned] = await this.db
      .select({ status: listings.status })
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.userId, userId)));
    if (!owned) throw new NotFoundException({ code: 'listing_not_found' });
    if (owned.status === 'archived') return;
    await this.db
      .update(listings)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(and(eq(listings.id, listingId), eq(listings.userId, userId), ne(listings.status, 'archived')));
  }

  private async ownedListing(userId: string, listingId: string) {
    const [row] = await this.db
      .select({ ...listingColumns, description: listings.description })
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.userId, userId)));
    if (!row) throw new NotFoundException({ code: 'listing_not_found' });
    return row;
  }

  private async page(where: SQL[], q: { limit: number; cursor?: string }) {
    if (q.cursor) {
      const c = decodeCursor(q.cursor);
      if (!c) throw new BadRequestException({ code: 'invalid_cursor' });
      // Compared at millisecond precision because the cursor carries a JS Date; Postgres keeps microseconds.
      where.push(sql`(${createdAtMs}, ${listings.id}) < (${c.createdAt.toISOString()}::timestamptz, ${c.id}::uuid)`);
    }
    const rows = await this.db
      .select(listingColumns)
      .from(listings)
      .where(and(...where))
      .orderBy(desc(createdAtMs), desc(listings.id))
      .limit(q.limit + 1);
    const items = rows.slice(0, q.limit);
    const last = items.at(-1);
    return { items, nextCursor: rows.length > q.limit && last ? encodeCursor(last) : null };
  }
}
