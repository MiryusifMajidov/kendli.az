import { drizzle } from 'drizzle-orm/node-postgres';
import { describe, expect, it } from 'vitest';
import { listings } from '../database/schema/index.js';
import { commentsCount, firstPhotoKey, likesCount } from './listing-cards.js';

describe('card subqueries in a select without joins', () => {
  // Without the table names, `listing_id = id` compared a photo or comment with itself and never matched.
  it('stay tied to the outer listing', () => {
    const { sql } = drizzle.mock().select({ firstPhotoKey, likesCount, commentsCount }).from(listings).toSQL();
    expect(sql).toContain('"listing_photos"."listing_id" = "listings"."id"');
    expect(sql).toContain('"likes"."listing_id" = "listings"."id"');
    expect(sql).toContain('"comments"."listing_id" = "listings"."id"');
  });
});
