import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { asc, eq } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import {
  landDetails, listingPhotos, listingTypes, listings, machineryDetails, marketDetails, serviceDetails, users,
} from '../database/schema/index.js';
import type { AccessClaims } from '../auth/tokens.service.js';
import type { Env } from '../config/env.js';
import { canViewListing, photoUrls } from './search.rules.js';

const detailTables = {
  land: landDetails,
  machinery: machineryDetails,
  market: marketDetails,
  service: serviceDetails,
} as const;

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

    const detailTable = detailTables[row.listing.category];
    const [[details], photos] = await Promise.all([
      this.db.select().from(detailTable).where(eq(detailTable.listingId, id)),
      this.db
        .select({ id: listingPhotos.id, objectKey: listingPhotos.objectKey, width: listingPhotos.width, height: listingPhotos.height })
        .from(listingPhotos)
        .where(eq(listingPhotos.listingId, id))
        .orderBy(asc(listingPhotos.position)),
    ]);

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
      details: details ? publicDetails(details) : null,
      photos: photos.map((p) => ({ id: p.id, width: p.width, height: p.height, urls: photoUrls(this.publicBase, p.objectKey) })),
      type: row.type,
      otherText,
      seller,
      location: location ? { lat: location.y, lng: location.x } : null,
    };
  }
}

/** Drops the join key and the raw land boundary geometry (WKB, not useful to clients). */
function publicDetails(row: Record<string, unknown>): Record<string, unknown> {
  const { listingId: _listingId, boundary: _boundary, ...rest } = row;
  return rest;
}
