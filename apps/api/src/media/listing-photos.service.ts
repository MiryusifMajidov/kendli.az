import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { listingPhotos, listings, users } from '../database/schema/index.js';
import { ImageProcessor } from './image-processor.js';
import {
  PHOTO_SIZES,
  PRIMARY_PHOTO_SIZE,
  canViewListingPhotos,
  isPermutation,
  listingPhotoPrefix,
  photoObjectKeys,
  photoSizeKey,
  photoSizePlan,
  photoSlotsLeft,
  type PhotoSize,
  type PhotoViewer,
} from './media.helpers.js';
import { MediaService } from './media.service.js';
import type { UploadedBinary } from './media.types.js';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type PhotoRow = typeof listingPhotos.$inferSelect;

export interface ListingPhotoView {
  id: string;
  position: number;
  width: number | null;
  height: number | null;
  urls: Record<PhotoSize, string>;
}

@Injectable()
export class ListingPhotosService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly media: MediaService,
    private readonly images: ImageProcessor,
  ) {}

  /** Photos of non-public listings are hidden (as not found) from everyone but the owner and moderators. */
  async list(listingId: string, viewerId: string | null): Promise<ListingPhotoView[]> {
    const [listing] = await this.db
      .select({ userId: listings.userId, status: listings.status })
      .from(listings)
      .where(eq(listings.id, listingId));
    if (!listing || !canViewListingPhotos(listing, await this.viewer(viewerId))) {
      throw new NotFoundException({ code: 'listing_not_found' });
    }
    return this.viewRows(await this.rows(this.db, listingId));
  }

  private async viewer(userId: string | null): Promise<PhotoViewer | null> {
    if (!userId) return null;
    const [row] = await this.db
      .select({ id: users.id, role: users.role })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)));
    return row ?? null;
  }

  async upload(userId: string, listingId: string, files: UploadedBinary[]): Promise<ListingPhotoView[]> {
    if (files.length === 0) throw new BadRequestException({ code: 'no_files' });
    await this.assertOwner(this.db, listingId, userId);
    const existing = await this.rows(this.db, listingId);
    if (files.length > photoSlotsLeft(existing.length)) throw tooManyPhotos();

    // Encode and upload before taking the row lock: image work is slow and must not block other writers.
    const prepared: { id: string; prefix: string; width: number; height: number }[] = [];
    const uploadedKeys: string[] = [];
    try {
      for (const file of files) {
        const id = randomUUID();
        const prefix = listingPhotoPrefix(listingId, id);
        const renditions = await this.images.renditions(file.buffer, photoSizePlan(prefix));
        for (const r of renditions) {
          await this.media.put(r.key, r.body, 'image/webp');
          uploadedKeys.push(r.key);
        }
        const primary = renditions.find((r) => r.key === photoSizeKey(prefix, PRIMARY_PHOTO_SIZE))!;
        prepared.push({ id, prefix, width: primary.width, height: primary.height });
      }

      await this.db.transaction(async (tx) => {
        await this.lockOwnedListing(tx, listingId, userId);
        const current = await this.rows(tx, listingId);
        if (prepared.length > photoSlotsLeft(current.length)) throw tooManyPhotos();
        const start = current.length === 0 ? 0 : Math.max(...current.map((p) => p.position)) + 1;
        await tx.insert(listingPhotos).values(
          prepared.map((p, i) => ({
            id: p.id,
            listingId,
            objectKey: p.prefix,
            position: start + i,
            width: p.width,
            height: p.height,
          })),
        );
        await this.resubmitRejected(tx, listingId);
      });
    } catch (err) {
      await this.media.deleteMany(uploadedKeys);
      throw err;
    }
    return this.viewRows(await this.rows(this.db, listingId));
  }

  async remove(userId: string, listingId: string, photoId: string): Promise<ListingPhotoView[]> {
    const removed = await this.db.transaction(async (tx) => {
      await this.lockOwnedListing(tx, listingId, userId);
      const [row] = await tx
        .delete(listingPhotos)
        .where(and(eq(listingPhotos.id, photoId), eq(listingPhotos.listingId, listingId)))
        .returning();
      if (!row) throw new NotFoundException({ code: 'photo_not_found' });
      await this.writePositions(tx, (await this.rows(tx, listingId)).map((p) => p.id));
      await this.resubmitRejected(tx, listingId);
      return row;
    });
    await this.media.deleteMany(photoObjectKeys(removed.objectKey));
    return this.viewRows(await this.rows(this.db, listingId));
  }

  async reorder(userId: string, listingId: string, photoIds: string[]): Promise<ListingPhotoView[]> {
    await this.db.transaction(async (tx) => {
      await this.lockOwnedListing(tx, listingId, userId);
      const current = await this.rows(tx, listingId);
      if (!isPermutation(photoIds, current.map((p) => p.id))) {
        throw new BadRequestException({ code: 'photo_ids_mismatch' });
      }
      await this.writePositions(tx, photoIds);
    });
    return this.viewRows(await this.rows(this.db, listingId));
  }

  /** Changing the photos may be the fix the moderator asked for, so a rejected listing goes back to the queue. */
  private async resubmitRejected(tx: Tx, listingId: string) {
    await tx
      .update(listings)
      .set({ status: 'pending', updatedAt: new Date() })
      .where(and(eq(listings.id, listingId), eq(listings.status, 'rejected')));
  }

  private async writePositions(tx: Tx, orderedIds: string[]) {
    for (const [position, id] of orderedIds.entries()) {
      await tx.update(listingPhotos).set({ position }).where(eq(listingPhotos.id, id));
    }
  }

  private rows(db: Database | Tx, listingId: string): Promise<PhotoRow[]> {
    return db
      .select()
      .from(listingPhotos)
      .where(eq(listingPhotos.listingId, listingId))
      .orderBy(asc(listingPhotos.position), asc(listingPhotos.id));
  }

  private viewRows(rows: PhotoRow[]): ListingPhotoView[] {
    return rows.map((r) => ({
      id: r.id,
      position: r.position,
      width: r.width,
      height: r.height,
      urls: Object.fromEntries(
        PHOTO_SIZES.map((size) => [size, this.media.publicUrl(photoSizeKey(r.objectKey, size))]),
      ) as Record<PhotoSize, string>,
    }));
  }

  private async findListingOwner(db: Database | Tx, listingId: string, lock = false): Promise<string> {
    const query = db.select({ userId: listings.userId }).from(listings).where(eq(listings.id, listingId));
    const [row] = lock ? await query.for('update') : await query;
    if (!row) throw new NotFoundException({ code: 'listing_not_found' });
    return row.userId;
  }

  private async assertOwner(db: Database | Tx, listingId: string, userId: string, lock = false) {
    const ownerId = await this.findListingOwner(db, listingId, lock);
    if (ownerId !== userId) throw new ForbiddenException({ code: 'not_listing_owner' });
  }

  /** Row lock on the listing serialises concurrent photo writes, so count limits and positions stay consistent. */
  private lockOwnedListing(tx: Tx, listingId: string, userId: string) {
    return this.assertOwner(tx, listingId, userId, true);
  }
}

function tooManyPhotos() {
  return new ConflictException({ code: 'too_many_photos' });
}
