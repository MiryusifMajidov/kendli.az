#!/usr/bin/env node
// Builds the demo photo pool from Wikimedia Commons (free licences only). Node 20+, no dependencies.
//
//   node scripts/demo/tools/fetch-photos.mjs search  <rawDir> [topic,..] -> <rawDir>/candidates.json
//   node scripts/demo/tools/fetch-photos.mjs download <rawDir>         -> scripts/demo/photos/*.jpg + CREDITS.json
//
// "search" runs one Commons API query per topic (see TOPICS) and stores the candidates with their
// licence metadata. A human then picks files into tools/selection.json ({ "<name>": "File:..." }).
// "download" re-reads each picked file's metadata, re-checks the licence and stores the 1280 px
// thumbnail (falling back to 960 px when the 1280 px file is larger than 350 KB).
// Politeness: one request at a time, 2 s apart, generic User-Agent, retry with backoff on 429/5xx.
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PHOTOS = resolve(HERE, '..', 'photos');
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'kendli-data-import/1.0';
const MAX_BYTES = 350 * 1024;
// Commons serves thumbnails in standard steps only (…, 960, 1280, …); other widths snap to these.
const WIDTHS = [1280, 960];

export const TOPICS = {
  farmland: ['Azerbaijan agriculture field', 'Azerbaijan farmland', 'Caucasus fields landscape agriculture'],
  orchard: ['Azerbaijan orchard', 'apple orchard trees rows', 'fruit orchard spring blossom'],
  pasture: ['Azerbaijan pasture mountains', 'Caucasus alpine meadow grazing'],
  fields: ['wheat field Azerbaijan', 'Shamakhi landscape fields', 'Ismayilli landscape', 'Gabala landscape fields', 'Shaki landscape meadow', 'Guba landscape'],
  tractor: ['MTZ-82 tractor', 'Belarus tractor field', 'tractor in field Azerbaijan'],
  combine: ['combine harvester wheat field', 'Niva combine harvester'],
  plough: ['tractor plough field', 'mouldboard plough'],
  seeder: ['seed drill tractor', 'grain seeder agricultural'],
  hay: ['hay bales field', 'haystack Azerbaijan'],
  potatoes: ['potatoes harvest', 'potato tubers'],
  apples: ['Quba apples', 'red apples crate'],
  hazelnuts: ['hazelnuts', 'hazelnut harvest'],
  pomegranates: ['pomegranates Azerbaijan', 'Goychay pomegranate', 'pomegranate fruit'],
  honey: ['honey jar', 'honeycomb frame beekeeping'],
  cheese: ['Azerbaijani cheese', 'white brined cheese'],
  eggs: ['chicken eggs basket', 'brown eggs'],
  cows: ['cows Azerbaijan', 'dairy cow pasture', 'cattle grazing Caucasus'],
  sheep: ['sheep Azerbaijan', 'sheep flock mountains'],
  goats: ['goats Azerbaijan', 'goat farm'],
  chickens: ['free range chickens', 'hens village yard'],
  greenhouse: ['greenhouse tomatoes', 'polytunnel greenhouse vegetables', 'greenhouse construction frame'],
  ploughing: ['ploughing field tractor', 'ploughed field soil'],
  spraying: ['crop sprayer tractor', 'orchard spraying'],
  vet: ['veterinarian cow', 'veterinary cattle'],
  transport: ['truck loaded hay', 'agricultural trailer tractor'],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function politeFetch(url, attempt = 0) {
  await sleep(2000);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if ((res.status === 429 || res.status >= 500) && attempt < 5) {
    const wait = Number(res.headers.get('retry-after')) * 1000 || 5000 * 2 ** attempt;
    console.warn(`  ${res.status}, retrying in ${wait / 1000}s`);
    await sleep(wait);
    return politeFetch(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

function apiUrl(params) {
  const q = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params });
  return `${API}?${q}`;
}

const strip = (html) => String(html ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/** Returns a normalised licence id, or null when the licence is not one we accept. */
export function acceptedLicense(meta) {
  const short = strip(meta?.LicenseShortName?.value).toLowerCase();
  const id = strip(meta?.License?.value).toLowerCase();
  if (meta?.NonFree?.value === 'true') return null;
  if (id === 'cc0' || short === 'cc0' || short.includes('cc0')) return 'CC0';
  if (id === 'pd' || short.startsWith('public domain') || id.startsWith('pd')) return 'Public domain';
  const m = (id || short).match(/^cc[- ]by(-sa)?[- ]([0-9.]+)/);
  if (m) return `CC BY${m[1] ? '-SA' : ''} ${m[2]}`;
  return null;
}

function describe(page) {
  const info = page.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata ?? {};
  return {
    title: page.title,
    mime: info.mime,
    width: info.width,
    height: info.height,
    license: acceptedLicense(meta),
    licenseRaw: strip(meta.LicenseShortName?.value),
    artist: strip(meta.Artist?.value) || strip(meta.Credit?.value) || 'Unknown',
    description: strip(meta.ImageDescription?.value).slice(0, 200),
    source: info.descriptionurl,
    thumburl: info.thumburl,
    thumbwidth: info.thumbwidth,
  };
}

async function search(rawDir, only) {
  let out = {};
  if (only) try { out = JSON.parse(await readFile(join(rawDir, 'candidates.json'), 'utf8')); } catch { /* fresh */ }
  for (const [topic, queries] of Object.entries(TOPICS)) {
    if (only && !only.includes(topic)) continue;
    out[topic] = [];
    for (const q of queries) {
      console.log(`search ${topic}: ${q}`);
      const res = await politeFetch(apiUrl({
        action: 'query', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '20',
        prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280',
      }));
      const json = await res.json();
      for (const p of json.query?.pages ?? []) {
        const d = describe(p);
        if (!d || d.mime !== 'image/jpeg' || !d.license || d.width < 1000) continue;
        if (!out[topic].some((c) => c.title === d.title)) out[topic].push({ query: q, ...d });
      }
    }
  }
  await writeFile(join(rawDir, 'candidates.json'), JSON.stringify(out, null, 2));
  console.log('wrote', join(rawDir, 'candidates.json'));
}

async function download(rawDir) {
  const selection = JSON.parse(await readFile(join(HERE, 'selection.json'), 'utf8'));
  await mkdir(PHOTOS, { recursive: true });
  const creditsPath = join(PHOTOS, 'CREDITS.json');
  let credits = [];
  try { credits = JSON.parse(await readFile(creditsPath, 'utf8')); } catch { /* first run */ }
  for (const [name, title] of Object.entries(selection)) {
    const file = `${name}.jpg`;
    const dest = join(PHOTOS, file);
    if (credits.some((c) => c.file === file) && (await stat(dest).catch(() => null))) continue;
    let saved = null;
    let d = null;
    for (const w of WIDTHS) {
      const res = await politeFetch(apiUrl({
        action: 'query', titles: title, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: String(w),
      }));
      const page = (await res.json()).query?.pages?.[0];
      d = page && describe(page);
      if (!d || !d.license || d.mime !== 'image/jpeg') { console.warn(`skip ${title}: licence/mime not accepted`); break; }
      const img = Buffer.from(await (await politeFetch(d.thumburl)).arrayBuffer());
      // JPEG magic bytes: we only ever store real JPEGs.
      if (img[0] !== 0xff || img[1] !== 0xd8) { console.warn(`skip ${title}: not a JPEG`); break; }
      if (img.length <= MAX_BYTES) { saved = img; break; }
      console.log(`  ${title} at ${w}px is ${Math.round(img.length / 1024)} KB, trying smaller`);
    }
    if (!saved) { console.warn(`no usable size for ${title}`); continue; }
    await writeFile(dest, saved);
    credits = credits.filter((c) => c.file !== file);
    credits.push({ file, title: d.title, author: d.artist, license: d.license, source: d.source, widthPx: d.thumbwidth });
    await writeFile(creditsPath, JSON.stringify(credits, null, 2) + '\n');
    console.log(`saved ${file} (${Math.round(saved.length / 1024)} KB, ${d.license})`);
  }
  void rawDir;
}

const [cmd, rawDir, topics] = process.argv.slice(2);
if (!rawDir || !['search', 'download'].includes(cmd)) {
  console.error('usage: fetch-photos.mjs search|download <rawDir>');
  process.exit(1);
}
await mkdir(rawDir, { recursive: true });
await (cmd === 'search' ? search(rawDir, topics?.split(',')) : download(rawDir));
