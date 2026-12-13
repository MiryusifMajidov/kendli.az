import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { listingPhotos, listings } from '../database/schema/index.js';
import type { Env } from '../config/env.js';
import type { MapQueryInput, SearchQueryInput } from './search.dto.js';
import { buildFilterSpec, parseBbox, photoUrl } from './search.rules.js';
import { isVip, orderForSort, sellerVisible, whereForSpec } from './search-sql.js';

const MAP_POINT_LIMIT = 500;

@Injectable()
export class SearchService {
  private readonly publicBase: string;

  constructor(@Inject(DB) private readonly db: Database, config: ConfigService<Env, true>) {
    this.publicBase = config.get('S3_PUBLIC_BASE', { infer: true });
  }

  async search(q: SearchQueryInput) {
    const where = and(...whereForSpec(this.db, buildFilterSpec(q)));
    const firstPhotoKey = sql<string | null>`(
      select ${listingPhotos.objectKey} from ${listingPhotos}
      where ${listingPhotos.listingId} = ${listings.id}
      order by ${listingPhotos.position} limit 1)`;

    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({
          id: listings.id,
          category: listings.category,
          dealType: listings.dealType,
          typeId: listings.typeId,
          title: listings.title,
          priceTotalQ: listings.priceTotalQ,
          priceUnitQ: listings.priceUnitQ,
          unit: listings.unit,
          quantity: listings.quantity,
          districtId: listings.districtId,
          village: listings.village,
          viewsCount: listings.viewsCount,
          bumpedAt: listings.bumpedAt,
          isVip: sql<boolean>`${isVip}`,
          photoKey: firstPhotoKey,
        })
        .from(listings)
        .where(where)
        .orderBy(...orderForSort(q.sort))
        .limit(q.limit)
        .offset((q.page - 1) * q.limit),
      this.db.select({ total: count() }).from(listings).where(where),
    ]);

    const items = rows.map(({ photoKey, ...card }) => ({
      ...card,
      photoUrl: photoKey ? photoUrl(this.publicBase, photoKey, 400) : null,
    }));
    return { items, total, page: q.page, limit: q.limit };
  }

  async mapPoints(q: MapQueryInput) {
    const bbox = parseBbox(q.bbox);
    if (!bbox) throw new BadRequestException({ code: 'bbox_invalid' });
    const envelope = sql`ST_MakeEnvelope(${bbox.minLng}, ${bbox.minLat}, ${bbox.maxLng}, ${bbox.maxLat}, 4326)`;
    const where: SQL[] = [eq(listings.status, 'active'), sellerVisible(this.db), sql`${listings.location} && ${envelope}`];
    if (q.category) where.push(eq(listings.category, q.category));

    const rows = await this.db
      .select({
        id: listings.id,
        title: listings.title,
        priceTotalQ: listings.priceTotalQ,
        priceUnitQ: listings.priceUnitQ,
        unit: listings.unit,
        location: listings.location,
      })
      .from(listings)
      .where(and(...where))
      .orderBy(desc(isVip), desc(listings.bumpedAt))
      .limit(MAP_POINT_LIMIT);

    return rows.flatMap(({ location, ...point }) =>
      location ? [{ ...point, lat: location.y, lng: location.x }] : [],
    );
  }
}
