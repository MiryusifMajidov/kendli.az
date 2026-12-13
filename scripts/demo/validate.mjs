#!/usr/bin/env node
// Offline check of scripts/demo/listings.json against the rules of POST /listings
// (apps/api/src/listings/listings.dto.ts + packages/shared units/pricing), re-implemented here so
// nothing is imported from apps/ or packages/. Also checks the demo-specific rules (photos exist,
// coordinates inside Azerbaijan and near the district centre, no phone numbers in text).
//
//   node scripts/demo/validate.mjs          exit code 0 = valid, 1 = problems printed
import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { D, LIMITS } from './tools/districts.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAX_PRICE_Q = 10_000_000_000;
const UNITS = {
  land: ['sot', 'ha'],
  machinery: ['eded', 'saat', 'gun', 'ay'],
  market: ['kq', 'ton', 'eded', 'yeshik', 'kise', 'bas'],
  service: ['sot', 'ha', 'saat'],
};
const ANIMAL_UNITS = ['bas'];
/** Slugs from apps/api/drizzle/0001_seed_listing_types.sql */
const TYPES = {
  land: ['land-arable', 'land-orchard', 'land-pasture', 'land-greenhouse', 'land-other'],
  machinery: ['mach-tractor', 'mach-combine', 'mach-plough', 'mach-seeder', 'mach-sprayer', 'mach-trailer', 'mach-other'],
  market: ['animal-cow', 'animal-heifer', 'animal-calf', 'animal-sheep', 'animal-goat', 'animal-poultry', 'animal-other'],
  service: ['svc-plough', 'svc-sowing', 'svc-harvest', 'svc-spraying', 'svc-greenhouse', 'svc-irrigation', 'svc-vet', 'svc-transport', 'svc-other'],
};
const BBOX = { minLat: 38.3, maxLat: 41.95, minLng: 44.7, maxLng: 50.6 };
const AZ_LETTERS = /[əğıışçöüƏĞİŞÇÖÜ]/;

const problems = [];
const doc = JSON.parse(await readFile(join(HERE, 'listings.json'), 'utf8'));
const credits = JSON.parse(await readFile(join(HERE, 'photos', 'CREDITS.json'), 'utf8'));
const creditFiles = new Set(credits.map((c) => c.file));
const ids = new Map(Object.values(D).map(([id, lng, lat]) => [id, { lng, lat }]));
const slugById = new Map(Object.entries(D).map(([slug, [id]]) => [id, slug]));

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const str = (v, max, min = 0) => typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;
const optStr = (v, max) => v === undefined || str(v, max);
const optBool = (v) => v === undefined || typeof v === 'boolean';
const optInt = (v, min, max = Infinity) => v === undefined || (Number.isInteger(v) && v >= min && v <= max);
const threeDecimals = (q) => Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-6;

function kmBetween(a, b) {
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// Sellers
if (!Array.isArray(doc.sellers) || doc.sellers.length !== 12) problems.push('sellers: expected 12 demo sellers');
for (const s of doc.sellers ?? []) {
  if (!/^\+9945000000(0[1-9]|1[0-2])$/.test(s.phone)) problems.push(`seller ${s.n}: phone ${s.phone} outside the reserved demo block`);
  if (!str(s.name, 80, 1)) problems.push(`seller ${s.n}: bad name`);
}

const seenKeys = new Set();
const titlesPerSeller = new Map();
for (const l of doc.listings ?? []) {
  const p = (msg) => problems.push(`${l.key ?? '?'}: ${msg}`);
  const b = l.body;
  if (!l.key || seenKeys.has(l.key)) p('missing or duplicate key');
  seenKeys.add(l.key);
  if (!Number.isInteger(l.seller) || l.seller < 1 || l.seller > 12) p('seller must be 1..12');
  if (!isObj(b)) { p('missing body'); continue; }
  const cat = b.category;
  if (!UNITS[cat]) { p(`unknown category ${cat}`); continue; }

  // base fields
  if (!['sale', 'rent'].includes(b.dealType)) p('dealType must be sale|rent');
  if (!str(b.title, 60, 3)) p(`title must be 3..60 chars (has ${b.title?.length})`);
  if (!str(b.description, 1000)) p('description must be ≤ 1000 chars');
  const sentences = (b.description.match(/[.!?](\s|$)/g) ?? []).length;
  if (sentences < 2 || sentences > 4) p(`description should have 2-4 sentences (has ${sentences})`);
  if (!AZ_LETTERS.test(`${b.title} ${b.description}`)) p('text has no Azerbaijani letters, check spelling');
  if (/(\+?994|\b0)\s?\(?\d{2}\)?[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/.test(`${b.title} ${b.description}`)) p('text contains a phone number');
  if (b.otherText !== undefined && !str(b.otherText, 40, 2)) p('otherText must be 2..40 chars');
  if (b.village !== undefined && !str(b.village, 80)) p('village must be ≤ 80 chars');

  // seller-level idempotency key
  const set = titlesPerSeller.get(l.seller) ?? new Set();
  if (set.has(b.title)) p('duplicate title for this seller (seed skips by title)');
  set.add(b.title);
  titlesPerSeller.set(l.seller, set);

  // type
  if (l.typeSlug !== undefined) {
    if (!TYPES[cat].includes(l.typeSlug)) p(`typeSlug ${l.typeSlug} is not a ${cat} type`);
    if (l.typeSlug.endsWith('-other') && !b.otherText) p('"Digər" type needs otherText');
  }

  // unit and price
  const negotiable = l.optional === 'negotiable';
  if (negotiable) {
    if (cat !== 'service') p('only services may be negotiable');
    if (!UNITS[cat].includes(b.unit)) p(`unit ${b.unit} not allowed for ${cat}`);
    if (b.priceMode !== 'negotiable') p('negotiable listing must use priceMode "negotiable"');
    if (b.amountQ !== undefined) p('negotiable listing must omit amountQ');
    if (b.quantity !== undefined && !(typeof b.quantity === 'number' && b.quantity > 0 && threeDecimals(b.quantity))) p('quantity, if given, must be > 0 with ≤ 3 decimals');
  } else {
    if (!UNITS[cat].includes(b.unit)) p(`unit ${b.unit} not allowed for ${cat}`);
    if (!['total', 'unit'].includes(b.priceMode)) p('priceMode must be total|unit');
    if (!Number.isInteger(b.amountQ) || b.amountQ <= 0 || b.amountQ > MAX_PRICE_Q) p('amountQ must be a positive integer ≤ 10^10');
    if (typeof b.quantity !== 'number' || b.quantity <= 0 || b.quantity > 1e9 || !threeDecimals(b.quantity)) p('quantity must be > 0 with ≤ 3 decimals');
    const totalQ = b.priceMode === 'total' ? b.amountQ : Math.round(b.amountQ * b.quantity);
    const unitQ = b.priceMode === 'total' ? Math.round(b.amountQ / b.quantity) : b.amountQ;
    if (unitQ < 1) p('unit price rounds to 0 qəpik');
    if (totalQ > MAX_PRICE_Q) p('total price above the API maximum');
  }

  // location
  const d = ids.get(b.districtId);
  if (!d) p(`unknown districtId ${b.districtId}`);
  const loc = b.location;
  if (!isObj(loc) || typeof loc.lat !== 'number' || typeof loc.lng !== 'number') p('location {lat,lng} required');
  else {
    if (loc.lat < BBOX.minLat || loc.lat > BBOX.maxLat || loc.lng < BBOX.minLng || loc.lng > BBOX.maxLng) p('location outside Azerbaijan bbox');
    if (d) {
      const limit = LIMITS[slugById.get(b.districtId)]?.r ?? 8;
      const km = kmBetween(d, loc);
      if (km > limit + 0.01) p(`location ${km.toFixed(1)} km from district centre (max ${limit})`);
    }
  }

  // category details (mirrors the discriminated union)
  if (cat === 'land') {
    const x = b.land;
    if (!isObj(x)) p('land details missing');
    else {
      if (!optStr(x.propertyType, 32) || !optStr(x.landCategory, 32)) p('land propertyType/landCategory ≤ 32 chars');
      for (const k of ['hasWater', 'hasDocument', 'nearRoad', 'hasPower']) if (!optBool(x[k])) p(`land.${k} must be boolean`);
    }
  }
  if (cat === 'machinery') {
    const x = b.machinery;
    if (!isObj(x)) p('machinery details missing');
    else {
      if (!optStr(x.brand, 40) || !optStr(x.model, 40)) p('brand/model ≤ 40 chars');
      if (!optInt(x.year, 1950, 2100)) p('year must be 1950..2100');
      if (x.condition !== undefined && !['new', 'used', 'repair'].includes(x.condition)) p('bad condition');
      if (!optInt(x.engineHours, 0)) p('engineHours must be a non-negative integer');
      if (!optBool(x.withDriver)) p('withDriver must be boolean');
      if (b.dealType === 'rent' && !['saat', 'gun', 'ay'].includes(b.unit)) p('machinery rent should be priced per saat/gun/ay');
      if (b.dealType === 'sale' && b.unit !== 'eded') p('machinery sale should be priced per ədəd');
    }
  }
  if (cat === 'market') {
    const x = b.market;
    if (!isObj(x) || !['product', 'animal'].includes(x.kind)) p('market.kind must be product|animal');
    else {
      if (!optStr(x.productName, 60) || !optStr(x.minOrder, 30) || !optStr(x.breed, 40)) p('market string too long');
      if (!optBool(x.wholesale) || !optBool(x.delivery) || !optBool(x.vaccinated)) p('market flags must be boolean');
      if (!optInt(x.ageMonths, 0) || !optInt(x.weightKg, 1)) p('ageMonths/weightKg must be integers');
      if (x.sex !== undefined && !['male', 'female'].includes(x.sex)) p('bad sex');
      if ((x.kind === 'animal') !== ANIMAL_UNITS.includes(b.unit)) p('animals must use "bas", products must not');
      if (x.kind === 'animal' && !l.typeSlug) p('animals should carry an animal type');
    }
  }
  if (cat === 'service') {
    if (!isObj(b.service) || typeof b.service.ownEquipment !== 'boolean') p('service.ownEquipment must be boolean');
  }

  // photos
  if (!Array.isArray(l.photos) || l.photos.length < 1 || l.photos.length > 4) p('needs 1-4 photos');
  else {
    if (new Set(l.photos).size !== l.photos.length) p('same photo used twice');
    for (const ph of l.photos) {
      const file = `${ph}.jpg`;
      const st = await stat(join(HERE, 'photos', file)).catch(() => null);
      if (!st) p(`photo ${file} missing`);
      else if (st.size > 350 * 1024) p(`photo ${file} larger than 350 KB`);
      if (!creditFiles.has(file)) p(`photo ${file} has no CREDITS.json entry`);
    }
  }
}

// every credited photo exists and carries an accepted licence
for (const c of credits) {
  if (!/^(CC0|Public domain|CC BY(-SA)? [0-9.]+)$/.test(c.license)) problems.push(`CREDITS ${c.file}: licence ${c.license} not accepted`);
  if (!c.author || !c.source?.startsWith('https://commons.wikimedia.org/')) problems.push(`CREDITS ${c.file}: author/source missing`);
}

const listings = doc.listings ?? [];
const byCat = listings.reduce((m, l) => ({ ...m, [l.body?.category]: (m[l.body?.category] ?? 0) + 1 }), {});
const districts = new Set(listings.map((l) => l.body?.districtId)).size;
console.log(`${listings.length} listings ${JSON.stringify(byCat)}, ${districts} districts, ${credits.length} photos`);
if (districts < 25) problems.push(`only ${districts} districts (want 25+)`);
if (problems.length) {
  console.error(problems.map((x) => `  - ${x}`).join('\n'));
  console.error(`${problems.length} problem(s)`);
  process.exit(1);
}
console.log('OK');
