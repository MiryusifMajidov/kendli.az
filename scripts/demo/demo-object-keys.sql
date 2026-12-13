-- Prints one S3 object key per line for every photo of a demo listing and every demo avatar.
-- Run BEFORE remove-demo.sql (afterwards the rows are gone):
--   psql "$DATABASE_URL" -At -f scripts/demo/demo-object-keys.sql > demo-object-keys.txt
-- Keys follow apps/api/src/media/media.helpers.ts: listing_photos.object_key is the prefix
-- listings/<listingId>/<photoId>, with renditions <prefix>/1600.webp, 960.webp, 400.webp.
WITH demo_users AS (
  SELECT id, avatar_url FROM users WHERE phone ~ '^\+9945000000(0[1-9]|1[0-2]|99)$'
)
SELECT p.object_key || '/' || s.size || '.webp'
FROM listing_photos p
JOIN listings l ON l.id = p.listing_id
CROSS JOIN (VALUES (1600), (960), (400)) AS s(size)
WHERE l.user_id IN (SELECT id FROM demo_users)
UNION ALL
-- Avatars are stored as a public URL; keep only the part from "avatars/" on.
SELECT substring(avatar_url FROM 'avatars/.*$')
FROM demo_users
WHERE avatar_url LIKE '%avatars/%'
ORDER BY 1;
