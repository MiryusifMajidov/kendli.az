import { sql, type SQL } from 'drizzle-orm';

/**
 * Wraps a subquery that refers to the outer row. In a select without joins drizzle prints the columns of a
 * selected sql`...` without their table, so `photos.listing_id = listings.id` becomes `listing_id = id` and
 * compares the inner table with itself. Drizzle does not rewrite nested fragments, so nesting keeps the names.
 */
export const correlated = <T>(query: SQL<T>): SQL<T> => sql<T>`${query}`;
