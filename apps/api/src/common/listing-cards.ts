import { sql } from 'drizzle-orm';
import { comments, likes, listingPhotos, listings } from '../database/schema/index.js';
import { correlated } from './correlated.js';
import { photoUrl } from '../search/search.rules.js';

/** Object prefix of a listing's first photo (lowest position), or null. Correlated with the outer `listings` row. */
export const firstPhotoKey = correlated(sql<string | null>`(
  select ${listingPhotos.objectKey} from ${listingPhotos}
  where ${listingPhotos.listingId} = ${listings.id}
  order by ${listingPhotos.position}, ${listingPhotos.id} limit 1)`);

/** Like count via the likes_listing_idx index; evaluated once per returned row, inside the same query. */
export const likesCount = correlated(sql<number>`(select count(*)::int from ${likes} where ${likes.listingId} = ${listings.id})`);

/** Visible (not deleted) comments, via comments_listing_created_idx. */
export const commentsCount = correlated(sql<number>`(
  select count(*)::int from ${comments}
  where ${comments.listingId} = ${listings.id} and ${comments.deletedAt} is null)`);

/** Card-size (400 px) webp rendition of a photo object prefix, or null when the listing has no photo. */
export function cardPhotoUrl(publicBase: string, key: string | null | undefined): string | null {
  return key ? photoUrl(publicBase, key, 400) : null;
}
