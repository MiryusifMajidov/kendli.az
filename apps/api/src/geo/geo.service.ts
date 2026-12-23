import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, eq, like, or, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { districts, villages } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import {
  type CreateVillageBody,
  type DistrictView,
  type Lang,
  REVERSE_MAX_DISTANCE_M,
  VILLAGE_SEARCH_LIMIT,
  foldName,
  toDistrictList,
} from './geo.logic.js';

const DISTRICTS_CACHE_TTL_S = 24 * 60 * 60;
const districtsCacheKey = (lang: Lang) => `geo:districts:${lang}`;

export interface VillageView {
  id: number;
  name: string;
}

@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);

  constructor(@Inject(DB) private readonly db: Database, @Inject(REDIS) private readonly redis: Redis) {}

  /** The cache is an optimisation only: a Redis outage falls back to the database instead of failing the picker. */
  async listDistricts(lang: Lang): Promise<DistrictView[]> {
    const key = districtsCacheKey(lang);
    const cached = await this.redis.get(key).catch((err: unknown) => {
      this.logger.warn(`districts cache read failed: ${String(err)}`);
      return null;
    });
    if (cached) return JSON.parse(cached) as DistrictView[];

    const rows = await this.db
      .select({ id: districts.id, nameAz: districts.nameAz, nameRu: districts.nameRu, kind: districts.kind, sort: districts.sort })
      .from(districts);
    const list = toDistrictList(rows, lang);
    // An empty table means the seed has not run yet; caching it would hide the seed for a day.
    if (list.length > 0) {
      await this.redis
        .set(key, JSON.stringify(list), 'EX', DISTRICTS_CACHE_TTL_S)
        .catch((err: unknown) => this.logger.warn(`districts cache write failed: ${String(err)}`));
    }
    return list;
  }

  async searchVillages(districtId: number, foldedQuery: string, lang: Lang): Promise<VillageView[]> {
    await this.assertDistrictExists(districtId);
    const prefix = `${foldedQuery}%`;
    const wordPrefix = `% ${foldedQuery}%`;
    const matches = foldedQuery
      ? or(
          like(villages.nameAzFolded, prefix),
          like(villages.nameRuFolded, prefix),
          like(villages.nameAzFolded, wordPrefix),
          like(villages.nameRuFolded, wordPrefix),
        )
      : undefined;
    // Without a query there is nothing to rank, and Postgres refuses a constant such as `true` in ORDER BY.
    const startsWithFirst = foldedQuery
      ? [sql`(${villages.nameAzFolded} like ${prefix} or ${villages.nameRuFolded} like ${prefix}) desc`]
      : [];

    const rows = await this.db
      .select({ id: villages.id, nameAz: villages.nameAz, nameRu: villages.nameRu })
      .from(villages)
      .where(and(eq(villages.districtId, districtId), matches))
      .orderBy(...startsWithFirst, asc(villages.nameAzFolded))
      .limit(VILLAGE_SEARCH_LIMIT);
    return rows.map((r) => ({ id: r.id, name: lang === 'ru' && r.nameRu ? r.nameRu : r.nameAz }));
  }

  async createVillage(input: CreateVillageBody) {
    await this.assertDistrictExists(input.districtId);
    const center = input.lat !== undefined && input.lng !== undefined ? { x: input.lng, y: input.lat } : null;
    const [row] = await this.db
      .insert(villages)
      .values({
        districtId: input.districtId,
        nameAz: input.nameAz,
        nameRu: input.nameRu ?? null,
        nameAzFolded: foldName(input.nameAz),
        nameRuFolded: input.nameRu ? foldName(input.nameRu) : null,
        center,
      })
      .onConflictDoNothing({ target: [villages.districtId, villages.nameAz] })
      .returning({ id: villages.id, districtId: villages.districtId, nameAz: villages.nameAz, nameRu: villages.nameRu });
    if (!row) throw new ConflictException({ code: 'village_exists' });
    return row;
  }

  /**
   * Nearest district centre within REVERSE_MAX_DISTANCE_M, measured on the spheroid (geography).
   * Wrapped in { district } so "nothing nearby" is still a JSON body rather than an empty response.
   */
  async reverse(lat: number, lng: number, lang: Lang) {
    const point = sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`;
    const distance = sql<number>`ST_Distance(${districts.center}::geography, ${point})`;
    const [row] = await this.db
      .select({ id: districts.id, nameAz: districts.nameAz, nameRu: districts.nameRu, kind: districts.kind, distanceM: distance })
      .from(districts)
      .where(sql`${districts.center} is not null and ST_DWithin(${districts.center}::geography, ${point}, ${REVERSE_MAX_DISTANCE_M})`)
      // Cities and their rayon share a centre; prefer the rayon, which is what rural sellers mean.
      .orderBy(distance, sql`${districts.kind} = 'rayon' desc`)
      .limit(1);
    if (!row) return { district: null };
    return {
      district: {
        id: row.id,
        name: lang === 'ru' ? row.nameRu : row.nameAz,
        kind: row.kind,
        distanceKm: Math.round(Number(row.distanceM) / 100) / 10,
      },
    };
  }

  private async assertDistrictExists(id: number) {
    const [row] = await this.db.select({ id: districts.id }).from(districts).where(eq(districts.id, id));
    if (!row) throw new NotFoundException({ code: 'district_not_found' });
  }
}
