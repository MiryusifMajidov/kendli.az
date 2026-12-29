import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, desc, eq, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { Events, type ListingCreatedEvent, type ListingPriceDroppedEvent } from '../common/events.js';
import { DB, type Database } from '../database/database.module.js';
import type { Env, ModerationMode } from '../config/env.js';
import { boundaryGeometry } from '../listings/boundary.js';
import { validateBoundary } from '../listings/boundary-db.js';
import { cardPhotoUrl, firstPhotoKey } from '../common/listing-cards.js';
import { landDetails, listings, users } from '../database/schema/index.js';
import { loadActiveAccount } from './account-access.js';
import type { EditListingInput, MyListingsQueryInput, PageQueryInput } from './users.dto.js';
import { decodeCursor, encodeCursor, markSoldDecision, planListingEdit, type EditPrice } from './users.rules.js';

const listingColumns = {
  id: listings.id,
  category: listings.category,
  dealType: listings.dealType,
  title: listings.title,
  status: listings.status,
  priceTotalQ: listings.priceTotalQ,
  priceUnitQ: listings.priceUnitQ,
  unit: listings.unit,
  priceMode: listings.priceMode,
  quantity: listings.quantity,
  village: listings.village,
  districtId: listings.districtId,
  viewsCount: listings.viewsCount,
  vipUntil: listings.vipUntil,
  createdAt: listings.createdAt,
  updatedAt: listings.updatedAt,
  rejectionReason: listings.rejectionReason,
  photoKey: firstPhotoKey,
};

type ListingRow = { photoKey: string | null } & Record<string, unknown>;

const createdAtMs = sql`date_trunc('milliseconds', ${listings.createdAt})`;

@Injectable()
export class MyListingsService {
  private readonly publicBase: string;
  private readonly moderationMode: ModerationMode;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly events: EventEmitter2,
    config: ConfigService<Env, true>,
  ) {
    this.publicBase = config.get('S3_PUBLIC_BASE', { infer: true });
    this.moderationMode = config.get('MODERATION_MODE', { infer: true });
  }

  /** Replaces the raw photo object prefix with the 400 px card URL. */
  private withPhoto<T extends ListingRow>({ photoKey, ...row }: T) {
    return { ...row, photoUrl: cardPhotoUrl(this.publicBase, photoKey) };
  }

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
      // Moderation notes and the typed price mode are for the owner only.
      items: page.items.map(({ status: _s, updatedAt: _u, rejectionReason: _r, priceMode: _p, vipUntil, ...rest }) => ({
        ...rest,
        isVip: vipUntil !== null && vipUntil > new Date(),
      })),
    };
  }

  async edit(userId: string, listingId: string, input: EditListingInput) {
    await loadActiveAccount(this.db, userId);
    const { priceMode, amountQ, quantity, boundary, ...rest } = input;
    const price: EditPrice | undefined =
      priceMode === 'negotiable'
        ? { mode: 'negotiable', quantity }
        : priceMode && amountQ !== undefined && quantity !== undefined
          ? { mode: priceMode, amountQ, quantity }
          : undefined;

    // Checked before the row lock: the PostGIS validity query does not need it.
    const validBoundary = boundary ? await validateBoundary(this.db, boundary) : null;

    const { priceDrop, recheck } = await this.db.transaction(async (tx) => {
      // Row lock so two concurrent edits cannot both read the old price and double-emit a drop.
      const [current] = await tx
        .select({
          status: listings.status,
          title: listings.title,
          description: listings.description,
          priceTotalQ: listings.priceTotalQ,
          priceUnitQ: listings.priceUnitQ,
          quantity: listings.quantity,
          unit: listings.unit,
          dealType: listings.dealType,
          category: listings.category,
        })
        .from(listings)
        .where(and(eq(listings.id, listingId), eq(listings.userId, userId)))
        .for('update');
      if (!current) throw new NotFoundException({ code: 'listing_not_found' });

      if (boundary !== undefined && current.category !== 'land') {
        throw new UnprocessableEntityException({ code: 'boundary_not_land' });
      }

      const plan = planListingEdit(current, { ...rest, price, boundaryChanged: boundary !== undefined }, this.moderationMode);
      if (!plan.ok) {
        if (plan.code !== 'invalid_price' && plan.code !== 'deal_type_unit_mismatch') throw new ConflictException({ code: plan.code });
        throw new UnprocessableEntityException({ code: plan.code });
      }
      await tx
        .update(listings)
        .set({
          ...plan.patch,
          // A plot drawn without a pin puts the pin at its centre; an existing pin is kept.
          ...(validBoundary
            ? { location: sql`coalesce(${listings.location}, ST_SetSRID(ST_MakePoint(${validBoundary.centroid.lng}, ${validBoundary.centroid.lat}), 4326))` }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(listings.id, listingId));
      if (boundary !== undefined) {
        await tx
          .update(landDetails)
          .set({ boundary: validBoundary ? boundaryGeometry(validBoundary.ring) : null })
          .where(eq(landDetails.listingId, listingId));
      }
      // A live listing that stays live after a new text or price must pass the automatic checks again.
      const contentChanged =
        plan.patch.title !== undefined || plan.patch.description !== undefined || plan.patch.priceTotalQ !== undefined;
      return { priceDrop: plan.priceDrop, recheck: contentChanged && current.status === 'active' && plan.patch.status === undefined };
    });

    if (recheck) {
      this.events.emit(Events.ListingTextEdited, { listingId, userId } satisfies ListingCreatedEvent);
    }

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
    return this.withPhoto(row);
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
    return {
      items: items.map((r) => this.withPhoto(r)),
      nextCursor: rows.length > q.limit && last ? encodeCursor(last) : null,
    };
  }
}
