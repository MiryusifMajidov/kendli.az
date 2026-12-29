import { BadRequestException, HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Redis } from 'ioredis';
import { Events, type ListingCreatedEvent, type ListingDecisionEvent } from '../common/events.js';
import type { Env, ModerationMode } from '../config/env.js';
import { boundaryGeometry } from './boundary.js';
import { validateBoundary, type ValidBoundary } from './boundary-db.js';
import { detectLang } from '../translation/translation.logic.js';
import { priceColumns } from './listings.rules.js';
import { DB, type Database } from '../database/database.module.js';
import {
  landDetails, listingTypes, listings, machineryDetails, marketDetails, serviceDetails, users,
} from '../database/schema/index.js';
import { takeRateLimitSlot } from '../engagement/rate-limit.js';
import { REDIS } from '../redis/redis.module.js';
import { sellerVisible } from '../search/search-sql.js';
import type { CreateListingInput, ListQueryInput } from './listings.dto.js';

/** Above the moderation flag for too many listings (20 a day), so moderators see a flood before it is stopped. */
export const LISTINGS_PER_DAY = 30;
const DAY_S = 24 * 3600;

type Cursor = { b: string; id: string };
const encode = (c: Cursor) => Buffer.from(JSON.stringify(c)).toString('base64url');
const decode = (s: string): Cursor => JSON.parse(Buffer.from(s, 'base64url').toString());

@Injectable()
export class ListingsService {
  private readonly moderationMode: ModerationMode;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly events: EventEmitter2,
    @Inject(REDIS) private readonly redis: Redis,
    config: ConfigService<Env, true>,
  ) {
    this.moderationMode = config.get('MODERATION_MODE', { infer: true });
  }

  /** Active listings, newest bump first, keyset-paginated so deep pages stay fast. */
  async list(q: ListQueryInput) {
    const where: SQL[] = [eq(listings.status, 'active'), sellerVisible(this.db)];
    if (q.category) where.push(eq(listings.category, q.category));
    if (q.dealType) where.push(eq(listings.dealType, q.dealType));
    if (q.districtId) where.push(eq(listings.districtId, q.districtId));
    if (q.cursor) {
      const c = decode(q.cursor);
      const at = new Date(c.b);
      where.push(or(lt(listings.bumpedAt, at), and(eq(listings.bumpedAt, at), lt(listings.id, c.id)))!);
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
        village: listings.village,
        viewsCount: listings.viewsCount,
        isVip: sql<boolean>`coalesce(${listings.vipUntil} > now(), false)`,
        bumpedAt: listings.bumpedAt,
      })
      .from(listings)
      .where(and(...where))
      .orderBy(desc(listings.bumpedAt), desc(listings.id))
      .limit(q.limit + 1);
    const hasMore = rows.length > q.limit;
    const items = rows.slice(0, q.limit);
    const last = items.at(-1);
    return { items, nextCursor: hasMore && last ? encode({ b: last.bumpedAt.toISOString(), id: last.id }) : null };
  }

  async get(id: string) {
    const [row] = await this.db
      .select({ listing: listings, sellerName: users.name, sellerVerified: users.verifiedLevel })
      .from(listings)
      .innerJoin(users, eq(users.id, listings.userId))
      .where(and(eq(listings.id, id), eq(listings.status, 'active'), isNull(users.blockedAt), isNull(users.deletedAt)));
    if (!row) throw new NotFoundException({ code: 'listing_not_found' });
    const { clientId: _clientId, ...listing } = row.listing;
    return { ...row, listing };
  }

  async create(userId: string, input: CreateListingInput) {
    // A retry of a draft that already arrived: checked first, so it needs no rate-limit slot.
    const existing = await this.findByClientId(userId, input.clientId);
    if (existing) return existing;

    const price = priceColumns(input);
    if (!price) throw new BadRequestException({ code: 'price_invalid' });

    if (input.typeId) {
      const [type] = await this.db.select().from(listingTypes).where(eq(listingTypes.id, input.typeId));
      if (!type || type.category !== input.category || !type.isActive) throw new BadRequestException({ code: 'type_invalid' });
      if (type.isOther && !input.otherText) throw new BadRequestException({ code: 'other_text_required' });
    }

    const boundary: ValidBoundary | null =
      input.category === 'land' && input.boundary ? await validateBoundary(this.db, input.boundary) : null;
    const location = input.location ?? (boundary ? boundary.centroid : undefined);
    // Post-moderation: the listing is live at once and moderators remove bad ones afterwards.
    const publishNow = this.moderationMode === 'post';
    if (!(await takeRateLimitSlot(this.redis, `rl:listing-create:${userId}`, LISTINGS_PER_DAY, DAY_S))) {
      throw new HttpException({ code: 'listing_rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
    }

    const created = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(listings)
        .values({
          userId,
          clientId: input.clientId,
          category: input.category,
          typeId: input.typeId,
          otherText: input.otherText,
          dealType: input.dealType,
          title: input.title,
          description: input.description,
          lang: detectLang(`${input.title} ${input.description}`),
          priceMode: price.priceMode,
          priceTotalQ: price.priceTotalQ,
          priceUnitQ: price.priceUnitQ,
          unit: input.unit,
          quantity: price.quantity,
          districtId: input.districtId,
          village: input.village,
          location: location ? { x: location.lng, y: location.lat } : undefined,
          status: publishNow ? 'active' : 'pending',
          ...(publishNow ? { bumpedAt: new Date() } : {}),
        })
        // Two sends of the same draft at once: the second waits here, then finds the first one's listing below.
        .onConflictDoNothing({ target: [listings.userId, listings.clientId] })
        .returning({ id: listings.id, status: listings.status });
      if (!created) return undefined;

      const listingId = created.id;
      switch (input.category) {
        case 'land':
          await tx.insert(landDetails).values({
            listingId,
            ...input.land,
            ...(boundary ? { boundary: boundaryGeometry(boundary.ring) } : {}),
          });
          break;
        case 'machinery': await tx.insert(machineryDetails).values({ listingId, ...input.machinery }); break;
        case 'market': await tx.insert(marketDetails).values({ listingId, ...input.market }); break;
        case 'service': await tx.insert(serviceDetails).values({ listingId, priceBasis: input.unit, ...input.service }); break;
      }
      return created;
    });
    if (!created) return (await this.findByClientId(userId, input.clientId))!;
    // Moderation runs its automatic checks on this event (flags only in 'post' mode).
    this.events.emit(Events.ListingCreated, { listingId: created.id, userId } satisfies ListingCreatedEvent);
    // Published straight away: same event as a moderator approval, so the owner hears 'Elanınız dərc olundu'
    // and saved-search alerts pick the listing up.
    if (created.status === 'active') {
      this.events.emit(Events.ListingApproved, { listingId: created.id, userId } satisfies ListingDecisionEvent);
    }
    return created;
  }

  private async findByClientId(userId: string, clientId: string | undefined) {
    if (!clientId) return undefined;
    const [row] = await this.db
      .select({ id: listings.id, status: listings.status })
      .from(listings)
      .where(and(eq(listings.userId, userId), eq(listings.clientId, clientId)));
    return row;
  }

  listTypes(category?: 'land' | 'machinery' | 'market' | 'service') {
    const where = [eq(listingTypes.isActive, true)];
    if (category) where.push(eq(listingTypes.category, category));
    return this.db.select().from(listingTypes).where(and(...where)).orderBy(listingTypes.sort, listingTypes.nameAz);
  }
}
