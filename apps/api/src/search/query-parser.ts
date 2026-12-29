import { normalizeText, stemWord } from './search.normalize.js';
import { termKey, type ListingCategory } from './synonyms.js';

/**
 * Understands free-text searches such as "Şəkidə 10 sot torpaq 20 minə qədər" or "трактор в Губе до
 * 15000 манат": district names with case endings, generic category words, prices and land areas.
 * Pure: the caller supplies the district names. Whatever is not understood stays as search text.
 */

export interface DistrictName {
  id: number;
  nameAz: string;
  nameRu: string;
  kind: 'city' | 'rayon';
}

export interface ParsedQuery {
  districtId?: number;
  category?: ListingCategory;
  /** Price cap in qəpik ("20 minə qədər" → 2_000_000). */
  priceMaxQ?: number;
  /** Land area in sot ("2 hektar" → 200). */
  areaSot?: number;
}

export interface ParseResult {
  parsed: ParsedQuery;
  /** The words left after removing what was understood, in the user's own spelling. */
  text: string;
}

interface Token {
  raw: string;
  norm: string;
}

/** Generic words that only name a category; they become a filter instead of required search text. */
const CATEGORY_WORDS: Record<ListingCategory, string[]> = {
  land: ['torpaq', 'torpax', 'torpaq sahəsi', 'sahə', 'yer', 'land', 'земля', 'участок', 'надел'],
  machinery: ['texnika', 'kənd texnikası', 'aqreqat', 'техника', 'сельхозтехника'],
  market: ['heyvan', 'heyvandarlıq', 'məhsul', 'bazar', 'животные', 'скот', 'продукты'],
  service: ['xidmət', 'xidmətlər', 'услуга', 'услуги'],
};

let categoryByStem: Map<string, ListingCategory> | null = null;
function categoryWords() {
  if (categoryByStem) return categoryByStem;
  categoryByStem = new Map();
  for (const [category, words] of Object.entries(CATEGORY_WORDS) as [ListingCategory, string[]][]) {
    for (const w of words) {
      const key = termKey(w);
      // Only single words can be consumed token by token.
      if (!key.includes(' ')) categoryByStem.set(key, category);
    }
  }
  // "torpağı" folds to "torpagi" and stems to "torpag".
  categoryByStem.set('torpag', 'land');
  return categoryByStem;
}

const CASE_SUFFIXES = ['ndan', 'nden', 'nda', 'nde', 'dan', 'den', 'da', 'de', 'ya', 'ye', 'na', 'ne', 'a', 'e', 'u', 'i', 'y'];

/** Candidate base forms of a place word: as typed, then with one case ending removed. */
function placeForms(norm: string): { form: string; stripped: boolean }[] {
  const forms = [{ form: norm, stripped: false }];
  for (const s of CASE_SUFFIXES) {
    if (norm.length - s.length >= 3 && norm.endsWith(s)) forms.push({ form: norm.slice(0, -s.length), stripped: true });
  }
  return forms;
}

/** Key of a district name: normalised, without "şəhəri" / "г.". */
function districtKey(name: string): string {
  return normalizeText(name)
    .replace(/\bseheri\b/g, '')
    .replace(/(^|\s)g\.\s*/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildDistrictIndex(districts: readonly DistrictName[]) {
  const byKey = new Map<string, DistrictName[]>();
  for (const d of districts) {
    for (const key of new Set([districtKey(d.nameAz), districtKey(d.nameRu)])) {
      if (key.length < 3 || key.includes(' ')) continue;
      byKey.set(key, [...(byKey.get(key) ?? []), d]);
    }
  }
  return byKey;
}
export type DistrictIndex = ReturnType<typeof buildDistrictIndex>;

function pickDistrict(list: DistrictName[], wantCity: boolean): DistrictName {
  return list.find((d) => (wantCity ? d.kind === 'city' : d.kind === 'rayon')) ?? list[0]!;
}

function matchDistrict(norm: string, index: DistrictIndex, wantCity: boolean): DistrictName | undefined {
  if (norm.length < 3) return undefined;
  const forms = placeForms(norm);
  for (const { form } of forms) {
    const hit = index.get(form);
    if (hit) return pickDistrict(hit, wantCity);
  }
  // "в Губе" → "gub" + "e": a stripped form may also be the start of a name whose last vowel changed.
  // Nothing looser: "гуси" (geese) → "gus" must not become Гусар.
  for (const { form, stripped } of forms) {
    if (!stripped) continue;
    for (const [key, list] of index) {
      if (key.startsWith(form) && key.length === form.length + 1 && /[aeiouy]$/.test(key)) return pickDistrict(list, wantCity);
    }
  }
  return undefined;
}

const TOKEN_RE = /\d+(?:[.,]\d+)*|₼|\p{L}+/gu;

function tokens(q: string): Token[] {
  const out: Token[] = [];
  for (const m of q.matchAll(TOKEN_RE)) out.push({ raw: m[0], norm: normalizeText(m[0]) });
  return out;
}

const isNumber = (t: Token | undefined) => !!t && /^\d/.test(t.raw);

/** "20.000" and "20,000" are thousands; "1,5" and "2.25" are decimals. */
function numberValue(raw: string): number {
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) return Number(raw.replace(/[.,]/g, ''));
  return Number(raw.replace(',', '.'));
}

function multiplier(norm: string): number | null {
  if (norm === 'k' || norm.startsWith('min') || norm.startsWith('tis')) return 1_000; // тыс → tis
  if (norm.startsWith('mln') || norm.startsWith('milyon') || norm.startsWith('million')) return 1_000_000;
  return null;
}

const isCurrency = (norm: string) => norm === '₼' || norm === 'azn' || norm === 'man' || norm.startsWith('manat');
const isUpTo = (norm: string) => ['qeder', 'qedar', 'dek', 'dak', 'kimi'].includes(norm);
const isUpToBefore = (norm: string) => ['do', 'max', 'maks', 'maksimum', 'maximum'].includes(norm);
/** Lone case endings typed apart from the number: "20 min-ə qədər", "20000-dək". */
const isLooseSuffix = (norm: string) => ['a', 'e', 'ya', 'ye', 'na', 'ne'].includes(norm);

function areaFactor(norm: string): number | null {
  if (norm.startsWith('sot')) return 1;
  if (norm === 'ha' || norm === 'ga' || norm.startsWith('hektar') || norm.startsWith('gektar')) return 100;
  return null;
}

const MAX_AREA_SOT = 1_000_000;
const MAX_PRICE_MANAT = 10_000_000;

export function parseQuery(q: string, districts: DistrictIndex): ParseResult {
  const toks = tokens(q);
  // Merge digit groups typed with spaces: "20 000" → "20000".
  for (let i = 0; i + 1 < toks.length; i++) {
    const a = toks[i]!;
    const b = toks[i + 1]!;
    if (/^\d{1,3}$/.test(a.raw) && /^\d{3}$/.test(b.raw)) {
      toks.splice(i, 2, { raw: a.raw + b.raw, norm: a.norm + b.norm });
      i--;
    }
  }

  const used = new Set<number>();
  const parsed: ParsedQuery = {};
  const words = categoryWords();

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!;
    if (used.has(i)) continue;

    if (isNumber(t)) {
      const value = numberValue(t.raw);
      if (!Number.isFinite(value)) continue;
      let j = i + 1;
      const next = () => toks[j]?.norm ?? '';
      const area = areaFactor(next());
      if (area !== null) {
        const sot = value * area;
        if (sot > 0 && sot <= MAX_AREA_SOT && parsed.areaSot === undefined) {
          parsed.areaSot = sot;
          used.add(i).add(j);
        }
        continue;
      }
      let manat = value;
      let isPrice = false;
      const mult = multiplier(next());
      if (mult !== null) {
        manat *= mult;
        isPrice = true;
        j++;
      }
      if (isCurrency(next())) {
        isPrice = true;
        j++;
      }
      if (isLooseSuffix(next())) j++;
      if (isUpTo(next())) {
        isPrice = true;
        j++;
      }
      const before = i > 0 && !used.has(i - 1) && isUpToBefore(toks[i - 1]!.norm);
      if (before) isPrice = true;
      if (isPrice && manat > 0 && manat <= MAX_PRICE_MANAT && parsed.priceMaxQ === undefined) {
        parsed.priceMaxQ = Math.round(manat * 100);
        for (let k = i; k < j; k++) used.add(k);
        if (before) used.add(i - 1);
      }
      continue;
    }

    if (parsed.districtId === undefined && t.norm.length >= 3) {
      const after = toks[i + 1]?.norm ?? '';
      const wantCity = after.startsWith('seher') || after.startsWith('gorod');
      const d = matchDistrict(t.norm, districts, wantCity);
      if (d) {
        parsed.districtId = d.id;
        used.add(i);
        if (/^(rayon|seher|gorod|r$)/.test(after)) used.add(i + 1);
        // "Quba r-nu": the "nu" after "r".
        if (after === 'r' && ['nu', 'nunda', 'n'].includes(toks[i + 2]?.norm ?? '')) used.add(i + 2);
        const prev = toks[i - 1]?.norm;
        if (prev === 'v' || prev === 'vo') used.add(i - 1);
        continue;
      }
    }

    const category = words.get(stemWord(t.norm)) ?? words.get(t.norm);
    if (category) {
      parsed.category ??= category;
      used.add(i);
    }
  }

  if (parsed.areaSot !== undefined && parsed.category === undefined) parsed.category = 'land';

  const text = toks
    .filter((_, i) => !used.has(i))
    .map((t) => t.raw)
    .join(' ');
  return { parsed, text };
}
