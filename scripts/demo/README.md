# Demo data (temporary)

Realistic sample listings so kəndli.az does not look empty before launch. Everything here is
**fake** and must be removed before the public launch (see "Removing the demo data").

- 89 listings in Azerbaijani: 28 land, 16 machinery, 29 market (17 products, 12 animals),
  16 services, in 42 districts. Coordinates are jittered up to 8 km around the district centre
  from `apps/api/src/geo/geo.sql` (less at borders and on the Caspian coast).
- 12 demo sellers with common first names only (Elşən, Gülnarə, Rəşad, Səbinə, Vüqar, Nərmin,
  Tofiq, Aygün, Ramil, Ülviyyə, Kamran, Zaur).
- 58 photos from Wikimedia Commons (CC0, public domain, CC BY, CC BY-SA only), 1–4 per listing.

## Demo accounts

| Who | Phone |
| --- | --- |
| 12 demo sellers | `+994 50 000 00 01` … `+994 50 000 00 12` |
| demo moderator (approves the demo listings) | `+994 50 000 00 99` |

These numbers are a block reserved for demo accounts: they belong to nobody, no SMS is ever sent
to them (the staging server runs with the fixed OTP code, `OTP_FIXED_CODE`), and once
`users.is_demo` exists the accounts are flagged demo by `mark-demo.sql`. The apps must never show
the phone number of an `is_demo` account (the reveal endpoint should refuse or show nothing); no
listing text contains a phone number.

## Files

| File | What it is |
| --- | --- |
| `listings.json` | the listings: `seller` (1–12), `typeSlug`, `photos`, and `body` = the exact `POST /listings` payload (prices in qəpik) |
| `photos/*.jpg`, `photos/CREDITS.json` | photo pool (≤ 1280 px, ≤ 350 KB) and per-file author, licence and source URL |
| `seed.mjs` | posts everything through the public API (no dependencies, Node 20+) |
| `validate.mjs` | offline check of `listings.json` against the API rules (no imports from `apps/`) |
| `mark-demo.sql` | flags the demo accounts after the `users.is_demo` migration |
| `remove-demo.sql`, `demo-object-keys.sql`, `remove-demo.mjs` | removal: DB rows, then S3 objects |
| `tools/build-listings.mjs` | source of the listing texts; regenerates `listings.json` deterministically |
| `tools/fetch-photos.mjs`, `tools/selection.json` | how the photo pool was searched and downloaded from Commons |

## Running the seed

```sh
node scripts/demo/validate.mjs                       # must print OK
node scripts/demo/seed.mjs --api http://HOST/api --dry-run
node scripts/demo/seed.mjs --api http://HOST/api --code 1234
```

Run it only against a server that has `OTP_FIXED_CODE` set. Without that setting the API sends a
real SMS for every `POST /auth/otp/request` (costs money, and the reserved numbers cannot receive
it), and verification fails.

What it does for each demo seller: OTP request + verify with `--code`, `PATCH /me` with the name,
`GET /me/listings` (titles that already exist are skipped, so re-running is safe), `POST /listings`
(type slugs are mapped to ids via `GET /listing-types`), then the photos one per request to
`POST /media/listings/:id/photos` (multipart field `photos`). Results go to `seeded.json`.

- Pauses 700 ms between calls (`--delay`) and retries 429/502/503/504 with back-off.
- Refresh tokens are cached in `.tokens.json` (git-ignored) so re-runs do not hit the OTP limit
  (20 requests/hour per IP, 5 per phone).
- Photo quota is 60 uploads/hour per user; the largest demo seller needs 18, so one run is enough.
  If a quota is hit anyway, run the script again an hour later: only missing photos are uploaded.
- The two "Razılaşma ilə" (negotiable) services send `priceMode: "negotiable"` with a normal
  service unit and no `amountQ`/`quantity`, as `apps/api/src/listings/listings.dto.ts` expects.
  If the server still runs an older API that answers 400, they are skipped with a note.
- `--only 1,2` seeds only some sellers.

### Approving the listings

New listings stay `pending`. To publish them:

1. Log the moderator in once (e.g. run the seed with `--moderator-phone +994500000099`; the
   approve step fails with a clear message because the role is not set yet).
2. `UPDATE users SET role = 'moderator' WHERE phone = '+994500000099';`
3. `node scripts/demo/seed.mjs --api http://HOST/api --code 1234 --moderator-phone +994500000099`
   — creates nothing new and approves every seeded listing that is still pending
   (`POST /admin/listings/:id/approve`).

After the `users.is_demo` migration: `psql "$DATABASE_URL" -f scripts/demo/mark-demo.sql`.

## Removing the demo data

Do this before the public launch. Take a backup first; the SQL is irreversible.

```sh
# 1. list the S3 keys of demo photos/avatars (read-only; must run before step 2)
node scripts/demo/remove-demo.mjs keys > demo-object-keys.txt
#    (or: psql "$DATABASE_URL" -At -f scripts/demo/demo-object-keys.sql > demo-object-keys.txt)

# 2. delete the rows: listings + photos rows + details, likes, saves, comments, conversations,
#    messages, flags, reports, promotions, then the demo users themselves
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/demo/remove-demo.sql

# 3. delete the objects (on the server, where the S3 endpoint is reachable)
S3_ENDPOINT=http://localhost:8333 S3_BUCKET=kendli-media S3_ACCESS_KEY=... S3_SECRET_KEY=... \
  node scripts/demo/remove-demo.mjs delete demo-object-keys.txt            # preview
S3_ENDPOINT=... node scripts/demo/remove-demo.mjs delete demo-object-keys.txt --execute
```

`remove-demo.mjs delete` only accepts keys shaped like `listings/<uuid>/<uuid>/{1600,960,400}.webp`
or `avatars/<uuid>/<uuid>.webp`. Manual alternative for step 3: delete the prefixes
`listings/<listingId>/` of the ids in `seeded.json` with any S3 client (for example
`aws s3 rm --recursive s3://kendli-media/listings/<id>/ --endpoint-url ...`). Redis keeps nothing that needs cleaning: refresh tokens
expire on their own.

Then delete this folder, or keep it out of the deploy.

## Photo credits

All photos are from Wikimedia Commons; the full list (file, title, author, licence, source URL) is
in `photos/CREDITS.json`.

| Licence | Photos |
| --- | --- |
| CC BY-SA (2.0/3.0/4.0) | 41 |
| CC BY (2.0/3.0/4.0) | 12 |
| Public domain | 3 |
| CC0 | 2 |

CC BY and CC BY-SA require attribution wherever the photo is shown. While the demo data is live,
the site should link to a credits page built from `photos/CREDITS.json` (author, licence, link to
the Commons page). Photos were picked without visible phone numbers, real names or brand logos as
the subject; none were edited beyond scaling and JPEG re-compression, so CC BY-SA does not oblige us to share changes.

Frequent authors: Aykhan Zayedzadeh (cows, sheep, goats, Quba and İsmayıllı landscapes),
Interfase (Şamaxı, Lahıc, Afurca), Matti Blume (Oğuz), Ymblanter (Şabran orchards),
Khagani Hasanov1988 (Xaçmaz), Moonsun1981 (Ivanovka wheat fields), plus geograph.org.uk
contributors for machinery.
