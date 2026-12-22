import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { asc, eq, getTableColumns, sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import {
  landDetails, listingPhotos, listingTypes, listings, machineryDetails, marketDetails, serviceDetails, users,
} from '../database/schema/index.js';
import type { AccessClaims } from '../auth/tokens.service.js';
import type { Env } from '../config/env.js';
import { boundaryFromGeoJson, sotFromSquareMeters } from '../listings/boundary.js';
import { canViewListing, photoUrls } from './search.rules.js';

const detailTables = {
  land: landDetails,
  machinery: machineryDetails,
  market: marketDetails,
  service: serviceDetails,
} as const;

/**
 * Detail columns without the land polygon: drizzle's geometry decoder only understands points and throws
 * "Unsupported geometry type" on a stored polygon. The boundary is read separately as GeoJSON.
 */
const { boundary: _boundaryColumn, ...landColumns } = getTableColumns(landDetails);
const selectDetails = (db: Database, category: keyof typeof detailTables, id: string) => {
  if (category === 'land') return db.select(landColumns).from(landDetails).where(eq(landDetails.listingId, id));
  const table = detailTables[category];
  return db.select().from(table).where(eq(table.listingId, id));
};

/** Everything the listing page needs in one response. */
@Injectable()
export class ListingDetailService {
  private readonly publicBase: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly jwt: JwtService,
    config: ConfigService<Env, true>,
  ) {
    this.publicBase = config.get('S3_PUBLIC_BASE', { infer: true });
  }

  /** The endpoint is public; a token only matters for owners previewing their own non-active listing. */
  async viewerIdFrom(authorization: string | undefined): Promise<string | undefined> {
    const [scheme, token] = (authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) return undefined;
    try {
      return (await this.jwt.verifyAsync<AccessClaims>(token)).sub;
    } catch {
      return undefined;
    }
  }

  async getFull(id: string, viewerId: string | undefined) {
    const [row] = await this.db
      .select({
        listing: listings,
        type: { nameAz: listingTypes.nameAz, nameRu: listingTypes.nameRu, isOther: listingTypes.isOther },
        seller: {
          id: users.id,
          name: users.name,
          avatarUrl: users.avatarUrl,
          verifiedLevel: users.verifiedLevel,
          memberSince: users.createdAt,
          /** Whether calling is possible at all; the number itself is only given out by POST /listings/:id/contact. */
          hasPhone: sql<boolean>`${users.phone} is not null`,
          deletedAt: users.deletedAt,
          blockedAt: users.blockedAt,
        },
      })
      .from(listings)
      .innerJoin(users, eq(users.id, listings.userId))
      .leftJoin(listingTypes, eq(listingTypes.id, listings.typeId))
      .where(eq(listings.id, id));

    const visible =
      row !== undefined &&
      canViewListing(
        {
          status: row.listing.status,
          ownerId: row.listing.userId,
          sellerHidden: row.seller.deletedAt !== null || row.seller.blockedAt !== null,
        },
        viewerId,
      );
    if (!visible) throw new NotFoundException({ code: 'listing_not_found' });
    const isOwner = viewerId === row.listing.userId;

    const [[details], photos, [plot]] = await Promise.all([
      selectDetails(this.db, row.listing.category, id) as Promise<Record<string, unknown>[]>,
      this.db
        .select({ id: listingPhotos.id, objectKey: listingPhotos.objectKey, width: listingPhotos.width, height: listingPhotos.height })
        .from(listingPhotos)
        .where(eq(listingPhotos.listingId, id))
        .orderBy(asc(listingPhotos.position)),
      // The polygon column is read as GeoJSON plus its true area on the ellipsoid, never as raw WKB.
      row.listing.category === 'land'
        ? this.db
            .select({
              geoJson: sql<string | null>`ST_AsGeoJSON(${landDetails.boundary})`,
              areaM2: sql<number | null>`ST_Area(${landDetails.boundary}::geography)`,
            })
            .from(landDetails)
            .where(eq(landDetails.listingId, id))
        : Promise.resolve([]),
    ]);
    const boundary = plot ? boundaryFromGeoJson(plot.geoJson) : null;

    const { location, userId: _userId, otherText, rejectionReason, ...listing } = row.listing;
    const { deletedAt: _deletedAt, blockedAt: _blockedAt, ...seller } = row.seller;
    return {
      listing: {
        ...listing,
        isVip: listing.vipUntil !== null && listing.vipUntil > new Date(),
        // Moderator notes are shown to the owner only.
        rejectionReason: isOwner ? rejectionReason : null,
      },
      isOwner,
      details: details
        ? {
            ...publicDetails(details),
            ...(row.listing.category === 'land'
              ? {
                  boundary,
                  boundaryAreaSot: boundary && plot?.areaM2 != null ? sotFromSquareMeters(Number(plot.areaM2)) : null,
                }
              : {}),
          }
        : null,
      photos: photos.map((p) => ({ id: p.id, width: p.width, height: p.height, urls: photoUrls(this.publicBase, p.objectKey) })),
      type: row.type,
      otherText,
      seller,
      location: location ? { lat: location.y, lng: location.x } : null,
    };
  }
}

/** Drops the join key and the raw land boundary geometry (WKB); land listings get it back as [lng, lat] points. */
function publicDetails(row: Record<string, unknown>): Record<string, unknown> {
  const { listingId: _listingId, boundary: _boundary, ...rest } = row;
  return rest;
}
