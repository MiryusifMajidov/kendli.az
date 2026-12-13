import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, lt, or, sql, type SQL } from 'drizzle-orm';
import { EventEmitter2 } from '@nestjs/event-emitter';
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
import type { CreateListingInput, ListQueryInput } from './listings.dto.js';

type Cursor = { b: string; id: string };
const encode = (c: Cursor) => Buffer.from(JSON.stringify(c)).toString('base64url');
const decode = (s: string): Cursor => JSON.parse(Buffer.from(s, 'base64url').toString());

@Injectable()
export class ListingsService {
  private readonly moderationMode: ModerationMode;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly events: EventEmitter2,
    config: ConfigService<Env, true>,
  ) {
    this.moderationMode = config.get('MODERATION_MODE', { infer: true });
  }

  /** Active listings, newest bump first, keyset-paginated so deep pages stay fast. */
  async list(q: ListQueryInput) {
    const where: SQL[] = [eq(listings.status, 'active')];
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
      .where(and(eq(listings.id, id), eq(listings.status, 'active')));
    if (!row) throw new NotFoundException({ code: 'listing_not_found' });
    return row;
  }

  async create(userId: string, input: CreateListingInput) {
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

    const created = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(listings)
        .values({
          userId,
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
        .returning({ id: listings.id, status: listings.status });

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
    // Moderation runs its automatic checks on this event (flags only in 'post' mode).
    this.events.emit(Events.ListingCreated, { listingId: created.id, userId } satisfies ListingCreatedEvent);
    // Published straight away: same event as a moderator approval, so the owner hears 'Elanınız dərc olundu'
    // and saved-search alerts pick the listing up.
    if (created.status === 'active') {
      this.events.emit(Events.ListingApproved, { listingId: created.id, userId } satisfies ListingDecisionEvent);
    }
    return created;
  }

  listTypes(category?: 'land' | 'machinery' | 'market' | 'service') {
    const where = [eq(listingTypes.isActive, true)];
    if (category) where.push(eq(listingTypes.category, category));
    return this.db.select().from(listingTypes).where(and(...where)).orderBy(listingTypes.sort, listingTypes.nameAz);
  }
}
