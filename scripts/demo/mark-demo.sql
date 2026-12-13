-- Flags the demo accounts. Run AFTER the migration that adds users.is_demo (boolean, default false).
--   psql "$DATABASE_URL" -f scripts/demo/mark-demo.sql
--
-- Demo sellers use the reserved block +994 50 000 00 01 ... +994 50 000 00 12 and the demo
-- moderator is +994 50 000 00 99. Note: a plain LIKE '+99450000000%' would only match 01-09,
-- so the numbers are matched exactly here.
BEGIN;

UPDATE users
SET is_demo = true
WHERE phone ~ '^\+9945000000(0[1-9]|1[0-2]|99)$';

-- Check: expect 12 sellers (+ the moderator once it has logged in).
SELECT phone, name, role, is_demo FROM users WHERE is_demo ORDER BY phone;

COMMIT;

-- The demo moderator used by seed.mjs --moderator-phone (run once, after it has logged in once
-- so the row exists):
--   UPDATE users SET role = 'moderator' WHERE phone = '+994500000099';
