#!/usr/bin/env node
// Seeds the demo listings (scripts/demo/listings.json) into a kəndli.az API through its public HTTP
// endpoints, exactly as a real seller would post them. Node 20+, no dependencies.
//
//   node scripts/demo/seed.mjs --api http://HOST/api --code 1234 [--moderator-phone +994500000099]
//
// Options
//   --api <url>              API base including /api (required)
//   --code <4 digits>        the fixed OTP code the staging server accepts (OTP_FIXED_CODE)
//   --moderator-phone <tel>  a moderator/admin account: approves every seeded pending listing
//   --only <n,n>             only these demo sellers (1-12)
//   --delay <ms>             pause between API calls (default 700; global limit is 120 req/min/IP)
//   --dry-run                print what would be sent, call nothing
//
// Idempotent-ish: a listing whose title already exists among the seller's own listings (GET
// /me/listings, any status except archived) is not created again; only its missing photos are
// uploaded. Results go to scripts/demo/seeded.json. Refresh tokens are cached in
// scripts/demo/.tokens.json (git-ignored) so re-runs do not burn the OTP rate limit (20/hour/IP).
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const HERE = dirname(fileURLToPath(import.meta.url));
const TOKENS = join(HERE, '.tokens.json');
const SEEDED = join(HERE, 'seeded.json');

const { values: args } = parseArgs({
  options: {
    api: { type: 'string' },
    code: { type: 'string' },
    'moderator-phone': { type: 'string' },
    only: { type: 'string' },
    delay: { type: 'string', default: '700' },
    'dry-run': { type: 'boolean', default: false },
  },
});
if (!args.api || (!args.code && !args['dry-run'])) {
  console.error('usage: node scripts/demo/seed.mjs --api http://HOST/api --code 1234 [--moderator-phone +994500000099] [--only 1,2] [--dry-run]');
  process.exit(1);
}
const API = args.api.replace(/\/+$/, '');
const DELAY = Number(args.delay);
const DRY = args['dry-run'];
const only = args.only ? new Set(args.only.split(',').map(Number)) : null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/** Same normalisation as apps/api/src/common/phone.ts. */
function normalizePhone(input) {
  let d = String(input).replace(/\D/g, '');
  if (d.startsWith('994')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d.length === 9 ? `+994${d}` : null;
}

class ApiError extends Error {
  constructor(status, body, method, path) {
    super(`${method} ${path} -> ${status} ${JSON.stringify(body)}`);
    this.status = status;
    this.body = body;
  }
}

/** fetch with a polite pause, JSON handling and retries on 429/502/503/504. */
async function call(method, path, { token, json, form, retries = 5 } = {}) {
  for (let attempt = 0; ; attempt++) {
    await sleep(DELAY);
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    let body;
    if (json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(json); }
    if (form) body = form();
    let res;
    try {
      res = await fetch(`${API}${path}`, { method, headers, body });
    } catch (e) {
      if (attempt >= retries) throw e;
      log(`  network error (${e.message}), retrying`);
      await sleep(3000 * 2 ** attempt);
      continue;
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (res.ok) return data;
    const code = data?.code ?? data?.message?.code;
    // Upload quotas are per hour: waiting here would stall the whole run, the caller decides.
    const retryable = (res.status === 429 && code !== 'upload_rate_limited' && code !== 'otp_rate_limited') || [502, 503, 504].includes(res.status);
    if (retryable && attempt < retries) {
      const wait = (Number(data?.retryAfter) || Number(res.headers.get('retry-after')) || 2 ** attempt * 5) * 1000 + 500;
      log(`  ${res.status} ${code ?? ''} on ${method} ${path}, waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      continue;
    }
    throw new ApiError(res.status, data, method, path);
  }
}

// --- auth ---------------------------------------------------------------------------------------
let tokenCache = {};
try { tokenCache = JSON.parse(await readFile(TOKENS, 'utf8')); } catch { /* first run */ }
const saveTokens = () => writeFile(TOKENS, JSON.stringify(tokenCache, null, 2) + '\n');

async function login(phone) {
  const cached = tokenCache[`${API} ${phone}`];
  if (cached) {
    try {
      const t = await call('POST', '/auth/refresh', { json: { refreshToken: cached } });
      tokenCache[`${API} ${phone}`] = t.refreshToken;
      await saveTokens();
      return t.accessToken;
    } catch (e) {
      log(`  cached session for ${phone} not usable (${e.status ?? e.message}), logging in again`);
    }
  }
  await call('POST', '/auth/otp/request', { json: { phone, channel: 'sms' } });
  const t = await call('POST', '/auth/otp/verify', { json: { phone, code: args.code } });
  tokenCache[`${API} ${phone}`] = t.refreshToken;
  await saveTokens();
  return t.accessToken;
}

// --- helpers ------------------------------------------------------------------------------------
async function myListings(token) {
  const items = [];
  let cursor = null;
  do {
    const q = new URLSearchParams({ limit: '50', ...(cursor ? { cursor } : {}) });
    const page = await call('GET', `/me/listings?${q}`, { token });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

const photoCache = new Map();
async function photoBlob(name) {
  if (!photoCache.has(name)) photoCache.set(name, await readFile(join(HERE, 'photos', `${name}.jpg`)));
  return new Blob([photoCache.get(name)], { type: 'image/jpeg' });
}

async function uploadPhotos(token, listingId, names) {
  let existing = 0;
  try {
    existing = (await call('GET', `/media/listings/${listingId}/photos`, { token })).length;
  } catch { /* fall through: treat as none */ }
  const missing = names.slice(existing);
  for (const name of missing) {
    const blob = await photoBlob(name);
    await call('POST', `/media/listings/${listingId}/photos`, {
      token,
      form: () => { const f = new FormData(); f.append('photos', blob, `${name}.jpg`); return f; },
    });
    log(`    photo ${name}.jpg uploaded`);
  }
  return existing + missing.length;
}

// --- main ---------------------------------------------------------------------------------------
const doc = JSON.parse(await readFile(join(HERE, 'listings.json'), 'utf8'));
let seeded = { api: API, sellers: {} };
try {
  const prev = JSON.parse(await readFile(SEEDED, 'utf8'));
  if (prev.api === API) seeded = prev;
} catch { /* first run */ }
const saveSeeded = () => writeFile(SEEDED, JSON.stringify({ ...seeded, updatedAt: new Date().toISOString() }, null, 2) + '\n');

if (DRY) {
  for (const l of doc.listings) {
    if (only && !only.has(l.seller)) continue;
    console.log(`[seller ${l.seller}] POST /listings ${l.body.category} "${l.body.title}" (${l.typeSlug ?? 'no type'}) + ${l.photos.length} photo(s)`);
  }
  console.log('dry run: nothing sent');
  process.exit(0);
}

const types = await call('GET', '/listing-types');
const typeIds = new Map(types.map((t) => [t.slug, t.id]));

const summary = { created: 0, existed: 0, skipped: [], failed: [], photos: 0 };
for (const seller of doc.sellers) {
  if (only && !only.has(seller.n)) continue;
  const phone = normalizePhone(seller.phone);
  log(`seller ${seller.n} ${seller.name} (${phone})`);
  let token;
  try {
    token = await login(phone);
  } catch (e) {
    log(`  login failed: ${e.message}`);
    summary.failed.push(`seller ${seller.n}: login ${e.status ?? ''} ${e.body?.code ?? e.message}`);
    continue;
  }
  const me = await call('GET', '/me', { token });
  if (me.name !== seller.name) await call('PATCH', '/me', { token, json: { name: seller.name, lang: 'az' } });

  const entry = (seeded.sellers[seller.n] ??= { name: seller.name, phone, userId: me.id, listings: [] });
  entry.userId = me.id;
  const mine = (await myListings(token)).filter((x) => x.status !== 'archived');
  const byTitle = new Map(mine.map((x) => [x.title, x]));

  let uploadsBlocked = false;
  for (const l of doc.listings.filter((x) => x.seller === seller.n)) {
    const body = { ...l.body };
    if (l.typeSlug) {
      const id = typeIds.get(l.typeSlug);
      if (id) body.typeId = id;
      else log(`  type ${l.typeSlug} not on this server, posting without a type`);
    }
    let listing = byTitle.get(body.title);
    if (listing) {
      summary.existed++;
      log(`  exists: ${body.title}`);
    } else {
      try {
        listing = await call('POST', '/listings', { token, json: body });
        summary.created++;
        log(`  created: ${body.title} (${listing.id})`);
      } catch (e) {
        if (l.optional && e.status === 400) {
          summary.skipped.push(`${l.key} (${l.optional} not supported by this API yet)`);
          log(`  skipped ${l.key}: API rejected the optional "${l.optional}" price (${e.body?.code ?? 400})`);
          continue;
        }
        summary.failed.push(`${l.key}: ${e.status ?? ''} ${JSON.stringify(e.body ?? e.message)}`);
        log(`  FAILED ${l.key}: ${e.message}`);
        continue;
      }
    }
    const rec = { key: l.key, id: listing.id, title: body.title, status: listing.status };
    entry.listings = entry.listings.filter((x) => x.key !== l.key).concat(rec);
    await saveSeeded();

    if (uploadsBlocked) continue;
    try {
      const n = await uploadPhotos(token, listing.id, l.photos);
      summary.photos += n;
    } catch (e) {
      if (e.body?.code === 'upload_rate_limited') {
        uploadsBlocked = true;
        summary.failed.push(`seller ${seller.n}: photo upload quota reached (60/hour). Re-run in an hour to add the missing photos.`);
        log('  photo quota reached for this seller, re-run later to add the rest');
      } else {
        summary.failed.push(`${l.key} photos: ${e.message}`);
        log(`  photo upload failed: ${e.message}`);
      }
    }
  }
}

// --- moderation ---------------------------------------------------------------------------------
if (args['moderator-phone']) {
  const modPhone = normalizePhone(args['moderator-phone']);
  log(`approving as moderator ${modPhone}`);
  try {
    const token = await login(modPhone);
    for (const entry of Object.values(seeded.sellers)) {
      for (const rec of entry.listings) {
        if (rec.status === 'active') continue;
        try {
          const r = await call('POST', `/admin/listings/${rec.id}/approve`, { token });
          rec.status = r.status;
          log(`  approved ${rec.key}`);
        } catch (e) {
          if (e.status === 409) { log(`  ${rec.key} is not pending (${e.body?.code}), left as is`); continue; }
          if (e.status === 403) throw new Error(`${modPhone} is not a moderator: set users.role = 'moderator' for it in SQL first`);
          summary.failed.push(`approve ${rec.key}: ${e.message}`);
        }
      }
    }
    await saveSeeded();
  } catch (e) {
    log(`  moderation stopped: ${e.message}`);
    summary.failed.push(`moderation: ${e.message}`);
  }
}

console.log('\nsummary', JSON.stringify(summary, null, 2));
console.log(`wrote ${SEEDED}`);
process.exit(summary.failed.length ? 2 : 0);
