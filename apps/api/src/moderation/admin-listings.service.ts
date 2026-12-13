import {
  BadRequestException, ConflictException, Inject, Injectable, NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, asc, eq, inArray, isNotNull, ne, type SQL } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { listingFlags, listingTypes, listings, users } from '../database/schema/index.js';
import {
  Events, type ListingDecisionEvent, type ListingMovedEvent,
} from '../common/events.js';
import { PAGE_SIZE } from './moderation.constants.js';
import type {
  CreateListingTypeInput, MoveOtherGroupInput, OtherGroupsQueryInput, RejectListingInput,
} from './moderation.dto.js';
import { isoMicros, pastCursor } from './keyset.js';
import { decodeCursor, encodeCursor, groupOtherTexts, normalizeOtherText } from './moderation.rules.js';

/** Upper bound on "Digər" rows grouped in memory; the backlog is reviewed long before it gets near this. */
const OTHER_ROWS_LIMIT = 5000;

type Category = 'land' | 'machinery' | 'market' | 'service';

@Injectable()
export class AdminListingsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly events: EventEmitter2,
  ) {}

  /** Oldest pending listings first, with the reasons they were flagged and who posted them. */
  async pending(rawCursor?: string) {
    const where: SQL[] = [eq(listings.status, 'pending')];
    if (rawCursor) {
      const c = decodeCursor(rawCursor);
      if (!c) throw new BadRequestException({ code: 'cursor_invalid' });
      where.push(pastCursor(listings.createdAt, listings.id, c, 'asc'));
    }
    const rows = await this.db
      .select({
        id: listings.id,
        category: listings.category,
        typeId: listings.typeId,
        otherText: listings.otherText,
        title: listings.title,
        description: listings.description,
        priceTotalQ: listings.priceTotalQ,
        priceUnitQ: listings.priceUnitQ,
        unit: listings.unit,
        quantity: listings.quantity,
        districtId: listings.districtId,
        village: listings.village,
        createdAt: listings.createdAt,
        cursorTs: isoMicros(listings.createdAt),
        seller: {
          id: users.id,
          name: users.name,
          phone: users.phone,
          verifiedLevel: users.verifiedLevel,
          blockedAt: users.blockedAt,
          createdAt: users.createdAt,
        },
      })
      .from(listings)
      .innerJoin(users, eq(users.id, listings.userId))
      .where(and(...where))
      .orderBy(asc(listings.createdAt), asc(listings.id))
      .limit(PAGE_SIZE + 1);

    const items = rows.slice(0, PAGE_SIZE);
    const flags = items.length
      ? await this.db
          .select({ listingId: listingFlags.listingId, code: listingFlags.code, detail: listingFlags.detail })
          .from(listingFlags)
          .where(inArray(listingFlags.listingId, items.map((i) => i.id)))
      : [];
    const last = items.at(-1);
    return {
      items: items.map(({ cursorTs: _, ...i }) => ({
        ...i,
        flags: flags.filter((f) => f.listingId === i.id).map(({ code, detail }) => ({ code, detail })),
      })),
      nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor({ t: last.cursorTs, id: last.id }) : null,
    };
  }

  async approve(listingId: string) {
    const [row] = await this.db.transaction(async (tx) => {
      const updated = await tx
        .update(listings)
        .set({ status: 'active', rejectionReason: null, updatedAt: new Date() })
        .where(and(eq(listings.id, listingId), eq(listings.status, 'pending')))
        .returning({ id: listings.id, userId: listings.userId });
      // Flags have been reviewed; clearing them keeps a later re-flag from mixing with old reasons.
      if (updated.length) await tx.delete(listingFlags).where(eq(listingFlags.listingId, listingId));
      return updated;
    });
    if (!row) throw await this.notPending(listingId);
    this.events.emit(Events.ListingApproved, { listingId, userId: row.userId } satisfies ListingDecisionEvent);
    return { id: listingId, status: 'active' as const };
  }

  async reject(listingId: string, input: RejectListingInput) {
    const [row] = await this.db
      .update(listings)
      .set({ status: 'rejected', rejectionReason: input.reason, updatedAt: new Date() })
      .where(and(eq(listings.id, listingId), inArray(listings.status, ['pending', 'active'])))
      .returning({ userId: listings.userId });
    if (!row) throw await this.notPending(listingId);
    this.events.emit(Events.ListingRejected, {
      listingId, userId: row.userId, reason: input.reason,
    } satisfies ListingDecisionEvent);
    return { id: listingId, status: 'rejected' as const };
  }

  private async notPending(listingId: string) {
    const [exists] = await this.db.select({ id: listings.id }).from(listings).where(eq(listings.id, listingId));
    return exists
      ? new ConflictException({ code: 'listing_not_pending' })
      : new NotFoundException({ code: 'listing_not_found' });
  }

  async otherGroups(q: OtherGroupsQueryInput) {
    return groupOtherTexts(await this.otherListings(q.category));
  }

  /** Listings still filed under a "Digər" type that a moderator can re-file. */
  private otherListings(category?: Category) {
    const where: SQL[] = [
      eq(listingTypes.isOther, true),
      isNotNull(listings.otherText),
      ne(listings.status, 'archived'),
    ];
    if (category) where.push(eq(listings.category, category));
    return this.db
      .select({ id: listings.id, userId: listings.userId, otherText: listings.otherText })
      .from(listings)
      .innerJoin(listingTypes, eq(listingTypes.id, listings.typeId))
      .where(and(...where))
      .orderBy(asc(listings.createdAt))
      .limit(OTHER_ROWS_LIMIT) as Promise<{ id: string; userId: string; otherText: string }[]>;
  }

  async createType(input: CreateListingTypeInput) {
    const [created] = await this.db
      .insert(listingTypes)
      .values({
        category: input.category,
        slug: input.slug,
        nameAz: input.nameAz,
        nameRu: input.nameRu,
        sort: input.sort ?? 100,
      })
      .onConflictDoNothing({ target: listingTypes.slug })
      .returning();
    if (!created) throw new ConflictException({ code: 'slug_taken' });
    return created;
  }

  async moveOtherGroup(input: MoveOtherGroupInput) {
    const [type] = await this.db.select().from(listingTypes).where(eq(listingTypes.id, input.typeId));
    if (!type) throw new NotFoundException({ code: 'type_not_found' });
    if (type.category !== input.category || type.isOther || !type.isActive) {
      throw new BadRequestException({ code: 'type_invalid' });
    }

    const key = normalizeOtherText(input.normalizedText);
    const matching = (await this.otherListings(input.category)).filter((l) => normalizeOtherText(l.otherText) === key);
    if (matching.length === 0) return { moved: 0 };

    // Re-checking the exact texts skips listings whose seller edited "Digər" since they were read.
    const texts = [...new Set(matching.map((l) => l.otherText))];
    const moved = await this.db
      .update(listings)
      .set({ typeId: type.id, otherText: null, updatedAt: new Date() })
      .where(and(
        inArray(listings.id, matching.map((l) => l.id)),
        inArray(listings.otherText, texts),
        eq(listings.category, input.category),
      ))
      .returning({ id: listings.id, userId: listings.userId });

    for (const l of moved) {
      this.events.emit(Events.ListingMovedToType, {
        listingId: l.id, userId: l.userId, typeNameAz: type.nameAz,
      } satisfies ListingMovedEvent);
    }
    return { moved: moved.length };
  }
}
