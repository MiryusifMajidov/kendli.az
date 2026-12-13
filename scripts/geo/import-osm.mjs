#!/usr/bin/env node
/**
 * kəndli.az: village / settlement import from OpenStreetMap.
 *
 * What it does
 *   1. Asks Overpass for every admin_level=6 boundary relation inside Azerbaijan (in OSM that level
 *      holds both the rayons and the cities of republican subordination; admin_level=4 is only the
 *      Nakhchivan Autonomous Republic), plus the admin_level=5 Baku city relation (EXTRA_RELATIONS),
 *      because the admin_level=6 "Bakı" relation covers only part of the city. Places matched by more
 *      than one boundary are resolved with a batched Overpass is_in lookup on their exact point.
 *   2. Matches each boundary to a district seeded in apps/api/src/geo/geo.sql (fixed ids) by its
 *      folded name with the suffixes "rayonu" / "İnzibati Ərazisi" / "район" removed. A few OSM
 *      boundaries that are not seeded districts are mapped by hand (see EXTRA_BOUNDARIES).
 *   3. For every matched boundary asks for nodes/ways/relations tagged
 *      place=city|town|village|hamlet|suburb inside that area ("out center" for ways/relations).
 *   4. Cleans and de-duplicates the result and writes
 *        scripts/geo/villages.json  [{ districtId, nameAz, nameRu, lat, lng, osmId }]
 *        scripts/geo/villages.sql   one idempotent INSERT ... ON CONFLICT (district_id, name_az) DO NOTHING
 *        scripts/geo/report.json    counts per district + everything that was dropped and why
 *
 * Usage
 *   node scripts/geo/import-osm.mjs <raw-cache-dir>
 *   The raw Overpass responses are cached as JSON in <raw-cache-dir>; delete it to re-download.
 *   With a warm cache the script makes no network requests, so the output is reproducible.
 *
 * Politeness: one request at a time, User-Agent "kendli-data-import/1.0", 2 s between requests,
 * exponential backoff on 429/504 and a fallback Overpass instance.
 *
 * License: the data is © OpenStreetMap contributors, available under the ODbL 1.0
 * (https://www.openstreetmap.org/copyright). Attribution is required wherever it is shown.
 *
 * Name folding reproduces foldName() from apps/api/src/geo/geo.logic.ts EXACTLY, because the API
 * folds search input with it and compares to name_az_folded / name_ru_folded.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RAW = process.argv[2];
if (!RAW) {
  console.error('usage: node scripts/geo/import-osm.mjs <raw-cache-dir>');
  process.exit(1);
}
fs.mkdirSync(RAW, { recursive: true });

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const UA = 'kendli-data-import/1.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- folding (copy of geo.logic.ts)
const FOLD_MAP = { ə: 'e', ı: 'i', ö: 'o', ü: 'u', ğ: 'g', ş: 's', ç: 'c', ё: 'е' };
export function foldName(input) {
  return input
    .normalize('NFC')
    .replace(/İ/g, 'i')
    .toLowerCase()
    .replace(/./gu, (ch) => FOLD_MAP[ch] ?? ch)
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------------------------------------------------------------- seeded districts (geo.sql)
function readDistricts() {
  const sql = fs.readFileSync(path.join(HERE, '../../apps/api/src/geo/geo.sql'), 'utf8');
  const re = /\((\d+), '([^']+)', '([^']+)', '([^']+)', '(city|rayon)'/g;
  const out = [];
  for (const m of sql.matchAll(re)) out.push({ id: +m[1], slug: m[2], nameAz: m[3], nameRu: m[4], kind: m[5] });
  if (out.length !== 78) throw new Error(`expected 78 districts in geo.sql, found ${out.length}`);
  return out;
}
const baseName = (s) =>
  foldName(s)
    .replace(/\b(rayonu|seheri|inzibati erazisi|seher)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** OSM boundaries that are not themselves seeded districts. null = no seeded district. */
const EXTRA_BOUNDARIES = {
  'qaradag rayonu': 1, // Qaradağ is a raion of Baku city
  hadrut: 65, // Hadrut belongs to Xocavənd rayonu
  'agdere rayonu': null, // abolished in 1991, territory not in the seed; points resolved via other boundaries only
};

/** Relations at other admin levels that must also be scanned: [relation id, district id, label]. */
const EXTRA_RELATIONS = [[3764541, 1, 'Bakı İnzibati Ərazisi (admin_level=5)']];

// ---------------------------------------------------------------- overpass with cache
let lastRequest = 0;
async function overpass(name, query) {
  const file = path.join(RAW, `${name}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let attempt = 0; attempt < 8; attempt++) {
    const wait = 2000 - (Date.now() - lastRequest);
    if (wait > 0) await sleep(wait);
    const url = ENDPOINTS[attempt % 2 === 0 ? 0 : 1];
    lastRequest = Date.now();
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }),
      });
    } catch (e) {
      console.warn(`  ${name}: network error ${e.message}, retrying`);
      await sleep(5000 * 2 ** attempt);
      continue;
    }
    if (res.ok) {
      const text = await res.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        console.warn(`  ${name}: non-JSON reply from ${url}, retrying`);
        await sleep(5000 * 2 ** attempt);
        continue;
      }
      if (json.remark && /runtime error|timed out/i.test(json.remark)) {
        console.warn(`  ${name}: ${json.remark}, retrying`);
        await sleep(5000 * 2 ** attempt);
        continue;
      }
      fs.writeFileSync(file, text);
      return json;
    }
    if ([429, 502, 503, 504].includes(res.status)) {
      console.warn(`  ${name}: HTTP ${res.status}, backing off`);
      await sleep(5000 * 2 ** attempt);
      continue;
    }
    throw new Error(`${name}: HTTP ${res.status} ${await res.text()}`);
  }
  throw new Error(`${name}: gave up`);
}

// ---------------------------------------------------------------- main
const districts = readDistricts();
const byId = new Map(districts.map((d) => [d.id, d]));
const DISTRICT_BASES = new Set(districts.map((d) => baseName(d.nameAz)));
const report = { generatedAt: new Date().toISOString(), unmatchedBoundaries: [], districtsWithoutBoundary: [], dropped: [], renamed: [], suspicious: [] };

const bounds = await overpass(
  'boundaries',
  '[out:json][timeout:180];area["ISO3166-1"="AZ"][admin_level=2]->.az;rel(area.az)[boundary=administrative][admin_level=6];out tags;',
);
if (bounds.osm3s?.timestamp_osm_base) report.osmTimestamp = bounds.osm3s.timestamp_osm_base;

// Match by base name and kind: OSM "X rayonu" -> rayon, "X İnzibati Ərazisi" / plain city name -> city.
const seededByKey = new Map();
for (const d of districts) seededByKey.set(`${d.kind}:${baseName(d.nameAz)}`, d.id);
const boundaries = []; // { relId, name, districtId|null }
for (const el of bounds.elements) {
  const name = el.tags['name:az'] || el.tags.name;
  const f = foldName(name);
  let districtId;
  if (f in EXTRA_BOUNDARIES) districtId = EXTRA_BOUNDARIES[f];
  else {
    const kind = /\brayonu\b/.test(f) ? 'rayon' : 'city';
    districtId = seededByKey.get(`${kind}:${baseName(name)}`) ?? seededByKey.get(`${kind === 'city' ? 'rayon' : 'city'}:${baseName(name)}`);
    if (districtId === undefined) {
      report.unmatchedBoundaries.push({ relId: el.id, name });
      districtId = null;
    }
  }
  boundaries.push({ relId: el.id, name, districtId });
}
// The whole city of Baku (all 12 raions, incl. the Absheron-peninsula settlements such as Mərdəkan,
// Buzovna, Maştağa) is the admin_level=5 relation "Bakı İnzibati Ərazisi"; the admin_level=6 "Bakı"
// relation covers only part of it. Add it explicitly.
for (const [relId, districtId, name] of EXTRA_RELATIONS) boundaries.push({ relId, name, districtId });
const covered = new Set(boundaries.map((b) => b.districtId));
for (const d of districts) if (!covered.has(d.id)) report.districtsWithoutBoundary.push({ id: d.id, nameAz: d.nameAz });

// Fetch places per boundary.
const RANK = { city: 5, town: 4, village: 3, hamlet: 2, suburb: 1 };
const places = new Map(); // osmId -> { el, boundaries: [] }
for (const b of boundaries) {
  console.log(`places in ${b.name} (r${b.relId})`);
  const json = await overpass(
    `places-${b.relId}`,
    `[out:json][timeout:180];area(id:${3600000000 + b.relId})->.a;nwr(area.a)[place~"^(city|town|village|hamlet|suburb)$"];out center tags;`,
  );
  for (const el of json.elements) {
    const id = `${el.type}/${el.id}`;
    if (!places.has(id)) places.set(id, { el, boundaries: [] });
    places.get(id).boundaries.push(b);
  }
}

// Ways/relations crossing a boundary are returned for every area they touch, and boundaries can
// overlap. For every place matched by more than one boundary, ask Overpass which admin_level=6
// areas contain its exact point (node position or way centre), in one batched is_in query.
const ambiguous = [...places.entries()].filter(([, p]) => new Set(p.boundaries.map((b) => b.relId)).size > 1);
if (ambiguous.length) {
  const relIds = new Set(boundaries.map((b) => b.relId));
  const parts = ambiguous.map(([, { el }], i) => {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    return `is_in(${lat},${lng})->.x${i};area.x${i}[boundary=administrative][admin_level~"^[56]$"];out ids;make sep n=${i};out;`;
  });
  const key = ambiguous.map(([id]) => id).join(',');
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const json = await overpass(`isin-${ambiguous.length}-${h.toString(16)}`, `[out:json][timeout:300];${parts.join('')}`);
  let acc = [];
  for (const e of json.elements) {
    if (e.type === 'area') acc.push(e.id - 3600000000);
    else if (e.tags && e.tags.n !== undefined) {
      const [, p] = ambiguous[+e.tags.n];
      const inside = p.boundaries.filter((b) => acc.includes(b.relId));
      p.boundaries = inside.length ? inside : p.boundaries;
      p.resolvedByIsIn = inside.length > 0;
      acc = [];
    }
  }
}

// Every folded place name in the download, to tell a disambiguation qualifier ("Laza Qəbələ", where
// "Laza" is also a village elsewhere) from a real two-word name ("Yeni Xocavənd", "Bəhruz Kəngərli").
const ALL_NAMES = new Set([...places.values()].map(({ el }) => foldName(el.tags['name:az'] || el.tags.name || '')));
const MODIFIERS = new Set(['yeni', 'kohne', 'bala', 'boyuk', 'kicik', 'yuxari', 'asagi', 'orta', 'qara', 'qizil', 'ag']);

// Resolve each place to one seeded district.
const candidates = [];
for (const [osmId, { el, boundaries: bs, resolvedByIsIn }] of places) {
  const t = el.tags;
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  let nameAz = (t['name:az'] || t.name || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  let nameRu = (t['name:ru'] || '').normalize('NFC').replace(/\s+/g, ' ').trim() || null;
  const drop = (reason) => report.dropped.push({ osmId, name: t.name ?? null, place: t.place, reason });

  const seeded = [...new Set(bs.map((b) => b.districtId).filter((x) => x !== null))];
  if (seeded.length === 0) { drop(`only inside unseeded boundary ${bs.map((b) => b.name).join(', ')}`); continue; }
  // A point inside both a city boundary and a rayon boundary belongs to the (smaller) city.
  let districtId = seeded[0];
  if (seeded.length > 1) {
    const cities = seeded.filter((id) => byId.get(id).kind === 'city');
    districtId = cities.length ? cities[0] : seeded[0];
    report.suspicious.push({ osmId, name: nameAz, note: `inside several districts ${seeded.join(',')}${resolvedByIsIn ? ' (even at its exact point)' : ' (is_in gave nothing)'}, chose ${districtId}` });
  }
  if (lat == null || lng == null) { drop('no coordinates'); continue; }
  if (!nameAz) { drop('no name'); continue; }
  // Drop a " \\ <district>" / " / <district>" qualifier some mappers append.
  nameAz = nameAz.replace(/\s*[\\/]\s*[^\\/]*$/u, '').trim() || nameAz;
  // Strip a trailing "kəndi" ("village") that some mappers put into the name.
  const stripped = nameAz.replace(/\s+kəndi$/iu, '').trim();
  if (stripped !== nameAz && stripped) nameAz = stripped;
  // Review fixes (see README "Clean-up rules"):
  // a) "Yemişanlı - Tayıflı yolu" and similar are roads, not settlements.
  if (/\syolu$/iu.test(nameAz)) { drop(`name "${nameAz}" is a road`); continue; }
  // b) A trailing parenthetical alternative name: "Ayaq Qərvənd (Ayaq Garvend)" -> "Ayaq Qərvənd".
  const noParen = nameAz.replace(/\s*\([^()]*\)$/u, '').trim();
  if (noParen && noParen !== nameAz) { report.renamed.push({ osmId, from: nameAz, to: noParen, why: 'parenthetical' }); nameAz = noParen; }
  // c) A trailing district-name qualifier mappers add to tell namesakes apart:
  //    "Laza Qəbələ" -> "Laza", "Nardaran Siyəzən" -> "Nardaran", "Xankəndi İsmayıllı" -> "Xankəndi".
  {
    const words = nameAz.split(' ');
    const restF = foldName(words.slice(0, -1).join(' '));
    if (words.length >= 2 && DISTRICT_BASES.has(foldName(words.at(-1))) && ALL_NAMES.has(restF) && !MODIFIERS.has(restF)) {
      const rest = words.slice(0, -1).join(' ');
      report.renamed.push({ osmId, from: nameAz, to: rest, why: 'district qualifier' });
      nameAz = rest;
    }
  }
  // d) English transliterations used as the only name ("Baghbanlar", "New Kanarchay"): convert the
  //    English digraphs to Azerbaijani letters. Only for names without any Azerbaijani-specific letter.
  let transliterated = false;
  if (!/[əğışöüçİ]/u.test(nameAz) && /(sh|ch|gh|kh|zh)|^New /iu.test(nameAz)) {
    const fixed = nameAz
      .replace(/^New /u, 'Yeni ')
      .replace(/[Ss]h/g, (m) => (m[0] === 'S' ? 'Ş' : 'ş'))
      .replace(/[Cc]h/g, (m) => (m[0] === 'C' ? 'Ç' : 'ç'))
      .replace(/[Gg]h/g, (m) => (m[0] === 'G' ? 'Ğ' : 'ğ'))
      .replace(/[Kk]h/g, (m) => (m[0] === 'K' ? 'X' : 'x'))
      .replace(/[Zz]h/g, (m) => (m[0] === 'Z' ? 'J' : 'j'));
    report.renamed.push({ osmId, from: nameAz, to: fixed, why: 'English transliteration, needs manual review' });
    nameAz = fixed;
    transliterated = true;
  }
  const fAz = foldName(nameAz);
  if (fAz.length < 2 || !/\p{L}/u.test(fAz)) { drop('name is not a settlement name'); continue; }
  if (nameAz.length > 80) { drop('name longer than 80'); continue; }
  if (nameRu && (nameRu.length > 80 || !foldName(nameRu))) nameRu = null;
  if (!/[a-zəğışöüç]/iu.test(nameAz)) { drop(`name "${nameAz}" is not in the Azerbaijani Latin alphabet (no name:az tag)`); continue; }

  // A district's own town (e.g. "Quba" in Quba rayonu, "Gəncə" in Gəncə, "Şuşa" for the Şuşa
  // city/rayon pair) is the district itself, not a village of it.
  const d = byId.get(districtId);
  const selfNames = new Set(districts.filter((x) => baseName(x.nameAz) === baseName(d.nameAz)).map((x) => baseName(x.nameAz)));
  if (selfNames.has(fAz)) { drop(`is the district ${d.nameAz} itself`); continue; }

  candidates.push({ districtId, nameAz, nameRu, lat: +lat.toFixed(6), lng: +lng.toFixed(6), osmId, rank: RANK[t.place] ?? 0, fAz, transliterated, hasAzTag: !!t['name:az'] });
}

// De-duplicate: same folded name within a district (also covers exact name_az collisions).
const groups = new Map();
for (const c of candidates) {
  const k = `${c.districtId}|${c.fAz}`;
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(c);
}
const perDistrictMedian = new Map();
for (const d of districts) {
  const pts = candidates.filter((c) => c.districtId === d.id);
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  if (pts.length) perDistrictMedian.set(d.id, { lat: med(pts.map((p) => p.lat)), lng: med(pts.map((p) => p.lng)) });
}
const villages = [];
for (const list of groups.values()) {
  if (list.length > 1) {
    const m = perDistrictMedian.get(list[0].districtId);
    const dist = (c) => (c.lat - m.lat) ** 2 + (c.lng - m.lng) ** 2;
    list.sort((a, b) => b.rank - a.rank || (a.osmId.startsWith('node') ? -1 : 0) - (b.osmId.startsWith('node') ? -1 : 0) || dist(a) - dist(b));
    for (const x of list.slice(1)) report.dropped.push({ osmId: x.osmId, name: x.nameAz, reason: `duplicate of ${list[0].osmId} in district ${x.districtId}` });
  }
  villages.push(list[0]);
}

// Fuzzy de-duplication: the same settlement is often mapped twice, a few hundred metres apart, under
// two spellings ("Udullu 1" / "Udullu Birinci", "Əlix" / "Elik", "Kiçik oba" / "Kiçikoba",
// "Rəsulzadə" / "Rəsulzadə qəsəbəsi"). Merge pairs in the same district that are within 500 m and whose
// normalised names are equal or within a small edit distance, never when their numbers differ
// ("Çağan" / "Çağan İkinci", "6 №-li Qayıdış" / "7 №-li Qayıdış").
const ORD = { birinci: '1', ikinci: '2', ucuncu: '3', dorduncu: '4' };
const fuzzyKey = (f) =>
  f.replace(/\s+qesebesi$/u, '').split(/[\s-]+/).map((w) => ORD[w] ?? w).filter(Boolean).sort().join('');
const digits = (k) => (k.match(/\d+/g) ?? []).join(',');
function lev(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}
const meters = (a, b) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371000;
};
// Prefer: not machine-transliterated, more Azerbaijani-specific letters (Məzrəli over Mazreli, Əlix over
// Elik), no "qəsəbəsi" suffix, then the longer spelling, then a name:az tag (typos usually drop a letter).
const quality = (c) =>
  (c.transliterated ? 0 : 100) +
  2 * (c.nameAz.replace(/\sqəsəbəsi$/iu, '').match(/[əğışöüçƏĞIŞÖÜÇİ]/gu)?.length ?? 0) -
  (/\sqəsəbəsi$/iu.test(c.nameAz) ? 30 : 0) +
  0.5 * c.nameAz.replace(/\sqəsəbəsi$/iu, '').length +
  (c.hasAzTag ? 0.1 : 0) +
  c.rank / 1000;
const merged = new Set();
for (let i = 0; i < villages.length; i++) {
  const a = villages[i];
  if (merged.has(a)) continue;
  for (let j = i + 1; j < villages.length; j++) {
    const b = villages[j];
    if (merged.has(b) || a.districtId !== b.districtId || meters(a, b) > 500) continue;
    const ka = fuzzyKey(a.fAz);
    const kb = fuzzyKey(b.fAz);
    if (digits(ka) !== digits(kb)) continue;
    const limit = Math.min(ka.length, kb.length) >= 6 ? 2 : 1;
    if (ka !== kb && lev(ka, kb) > limit) continue;
    const [keep, lose] = quality(a) >= quality(b) ? [a, b] : [b, a];
    if (!keep.nameRu && lose.nameRu) keep.nameRu = lose.nameRu;
    merged.add(lose);
    report.dropped.push({ osmId: lose.osmId, name: lose.nameAz, reason: `spelling variant of "${keep.nameAz}" (${keep.osmId}) ${Math.round(meters(a, b))} m away` });
    if (lose === a) break;
  }
}
villages.splice(0, villages.length, ...villages.filter((v) => !merged.has(v)));
villages.sort((a, b) => a.districtId - b.districtId || a.fAz.localeCompare(b.fAz));

// ---------------------------------------------------------------- outputs
const out = villages.map(({ districtId, nameAz, nameRu, lat, lng, osmId }) => ({ districtId, nameAz, nameRu, lat, lng, osmId }));
fs.writeFileSync(path.join(HERE, 'villages.json'), JSON.stringify(out, null, 1) + '\n');

const q = (s) => (s == null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);
const rows = out.map(
  (v) =>
    `  (${v.districtId}, ${q(v.nameAz)}, ${q(v.nameRu)}, ${q(foldName(v.nameAz))}, ${v.nameRu ? q(foldName(v.nameRu)) : 'NULL'}, ST_SetSRID(ST_MakePoint(${v.lng}, ${v.lat}), 4326))`,
);
const sql = `-- Villages and settlements of Azerbaijan, generated by scripts/geo/import-osm.mjs. Safe to re-run.
-- Source: OpenStreetMap via the Overpass API (data as of ${report.osmTimestamp ?? 'unknown'}).
-- © OpenStreetMap contributors, ODbL 1.0 — https://www.openstreetmap.org/copyright
-- Folded columns use the same folding as foldName() in apps/api/src/geo/geo.logic.ts.
BEGIN;
INSERT INTO villages (district_id, name_az, name_ru, name_az_folded, name_ru_folded, center) VALUES
${rows.join(',\n')}
ON CONFLICT (district_id, name_az) DO NOTHING;
COMMIT;
`;
fs.writeFileSync(path.join(HERE, 'villages.sql'), sql);

report.total = out.length;
report.perDistrict = districts.map((d) => ({ id: d.id, nameAz: d.nameAz, count: out.filter((v) => v.districtId === d.id).length }));
fs.writeFileSync(path.join(HERE, 'report.json'), JSON.stringify(report, null, 1) + '\n');
console.log(`wrote ${out.length} villages; dropped ${report.dropped.length}; unmatched boundaries ${report.unmatchedBoundaries.length}; districts without boundary ${report.districtsWithoutBoundary.length}`);
