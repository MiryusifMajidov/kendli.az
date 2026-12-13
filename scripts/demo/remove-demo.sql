-- Removes ALL demo data: listings of demo accounts (with photos rows, details, engagement,
-- comments, conversations, messages, flags, reports, promotions) and the demo accounts themselves.
-- Irreversible: take a backup first (infra nightly backup or pg_dump).
--
--   1. node scripts/demo/remove-demo.mjs keys > demo-object-keys.txt      (lists S3 keys, read-only)
--      or: psql "$DATABASE_URL" -At -f scripts/demo/demo-object-keys.sql > demo-object-keys.txt
--   2. psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/demo/remove-demo.sql
--   3. delete the listed objects from the bucket (see README.md, "Removing the demo data")
--
-- Demo accounts are found by users.is_demo when that column exists, otherwise by the reserved
-- phone numbers (+994 50 000 00 01..12 and 99), so the script also works before the migration.
BEGIN;

CREATE TEMP TABLE demo_users ON COMMIT DROP AS
SELECT id FROM users WHERE phone ~ '^\+9945000000(0[1-9]|1[0-2]|99)$';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'is_demo') THEN
    INSERT INTO demo_users SELECT id FROM users WHERE is_demo AND id NOT IN (SELECT id FROM demo_users);
  END IF;
END $$;

CREATE TEMP TABLE demo_listings ON COMMIT DROP AS
SELECT id FROM listings WHERE user_id IN (SELECT id FROM demo_users);

SELECT (SELECT count(*) FROM demo_users) AS demo_users, (SELECT count(*) FROM demo_listings) AS demo_listings;

-- Things that point at demo listings or users without ON DELETE CASCADE.
DELETE FROM payments WHERE promotion_id IN (
  SELECT id FROM promotions WHERE listing_id IN (SELECT id FROM demo_listings) OR user_id IN (SELECT id FROM demo_users));
DELETE FROM promotions WHERE listing_id IN (SELECT id FROM demo_listings) OR user_id IN (SELECT id FROM demo_users);
DELETE FROM payments WHERE user_id IN (SELECT id FROM demo_users);

-- Conversations about demo listings, or where a demo user takes part (messages cascade).
DELETE FROM conversations
WHERE listing_id IN (SELECT id FROM demo_listings)
   OR buyer_id IN (SELECT id FROM demo_users)
   OR seller_id IN (SELECT id FROM demo_users);
DELETE FROM messages WHERE sender_id IN (SELECT id FROM demo_users);

-- Comments on demo listings (replies cascade) and comments written by demo users elsewhere.
DELETE FROM comments WHERE listing_id IN (SELECT id FROM demo_listings) OR user_id IN (SELECT id FROM demo_users);

-- Reports about or by demo users; verification requests of demo users.
DELETE FROM reports
WHERE reporter_id IN (SELECT id FROM demo_users) OR target_user_id IN (SELECT id FROM demo_users);
UPDATE reports SET decided_by = NULL WHERE decided_by IN (SELECT id FROM demo_users);
DELETE FROM verification_requests WHERE user_id IN (SELECT id FROM demo_users);
UPDATE verification_requests SET decided_by = NULL WHERE decided_by IN (SELECT id FROM demo_users);

-- The listings. CASCADE removes listing_photos, land/machinery/market/service_details, likes,
-- saves, listing_events, listing_stats_daily, listing_flags.
DELETE FROM listings WHERE id IN (SELECT id FROM demo_listings);

-- The accounts. CASCADE removes likes, saves, notifications, push tokens, notification prefs,
-- saved searches and user blocks.
DELETE FROM users WHERE id IN (SELECT id FROM demo_users);

SELECT count(*) AS remaining_demo_users FROM users WHERE phone ~ '^\+9945000000(0[1-9]|1[0-2]|99)$';

COMMIT;

-- Not in Postgres: refresh tokens live in Redis and expire on their own; photo/avatar objects live
-- in the S3 bucket (listings/<listingId>/<photoId>/{1600,960,400}.webp, avatars/<userId>/...).
