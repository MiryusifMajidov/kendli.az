
/**
 * Query normalisation for smart search. Everything here mirrors the SQL function az_search()
 * (drizzle/0009_smart_search.sql): az_fold() first, then Cyrillic (Russian and Azerbaijani Cyrillic) to
 * Azerbaijani-style Latin, so "трактор" and "Traktor" both become "traktor" and "картошка" becomes
 * "kartoska", the same as the folded "kartoşka". Keep the two in sync (the migration lists the same letters in the same order).
 */

/**
 * Pre-folds search text for word splitting and de-duplication. General accent stripping is left to the
 * SQL az_fold(), which is applied to both the column and the pattern: unaccent's rules differ from
 * Unicode mark removal (e.g. Cyrillic й must stay й to meet the folded column).
 */
export function azFold(text: string): string {
  const az: Record<string, string> = {
    İ: 'i', I: 'i', ı: 'i', Ə: 'e', ə: 'e', Ö: 'o', ö: 'o', Ü: 'u', ü: 'u', Ğ: 'g', ğ: 'g', Ş: 's', ş: 's', Ç: 'c', ç: 'c',
  };
  return text
    .normalize('NFC')
    .replace(/[İIıƏəÖöÜüĞğŞşÇç]/g, (ch) => az[ch] ?? ch)
    .toLowerCase()
    .replace(/̇/g, '');
}

/** Multi-letter Cyrillic replacements, applied before the single-letter table (same order as the SQL). */
const CYRILLIC_MULTI: [string, string][] = [
  ['щ', 'sc'],
  ['ц', 'ts'],
  ['я', 'ya'],
  ['ю', 'yu'],
  ['ж', 'j'],
];

// Azerbaijani Latin conventions: х→x, ч→c (ç folded), ш→s (ş folded), ҹ→c, ә→e, ө→o, ү→u, ғ/ҝ→g, һ→h, ј→y.
const CYRILLIC_FROM = 'абвгдезийклмнопрстуфхчшыэәөүғҝһҹјі';
const CYRILLIC_TO = 'abvgdeziyklmnoprstufxcsieeougghcyi';
/** Hard and soft signs have no Latin counterpart and are dropped. */
const CYRILLIC_DROP = 'ъь';

const SINGLE = new Map<string, string>();
for (let i = 0; i < CYRILLIC_FROM.length; i++) SINGLE.set(CYRILLIC_FROM[i]!, CYRILLIC_TO[i]!);
for (const ch of CYRILLIC_DROP) SINGLE.set(ch, '');

/** Lowercase Cyrillic to Latin; other characters pass through. Expects lowercase input. */
export function transliterate(lower: string): string {
  let out = lower;
  for (const [from, to] of CYRILLIC_MULTI) out = out.split(from).join(to);
  return out.replace(/[Ѐ-ӿ]/g, (ch) => SINGLE.get(ch) ?? ch);
}

/**
 * az_fold + Cyrillic transliteration + accent stripping: the TS twin of SQL az_search().
 * unaccent turns ё into е (before transliteration), so ё becomes "e" here too.
 */
export function normalizeText(text: string): string {
  const folded = azFold(text).replace(/ё/g, 'е');
  return transliterate(folded).normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
}

/**
 * Light Azerbaijani suffix stripping (plural, possessive and case endings, which also cover the common
 * Russian noun endings after transliteration). Operates on normalised text, so ə/ı/ü are already e/i/u.
 * At most one case ending and one plural ending are removed and a stem is never shorter than 3 letters.
 * Stems are word prefixes, so search matches a stem at the start of a word in the listing text.
 */
const CASE_ENDINGS = ['ndan', 'nden', 'dan', 'den', 'tan', 'ten', 'nda', 'nde', 'nin', 'nun', 'ni', 'nu', 'ya', 'ye', 'da', 'de', 'ta', 'te', 'i', 'u', 'a', 'e'];
const PLURAL_ENDINGS = ['lar', 'ler'];
const MIN_STEM = 3;

function stripOne(word: string, endings: readonly string[]): string {
  for (const end of endings) {
    // Endings that start with n follow a possessive vowel (rayonunda); on short words they are more
    // often part of the stem (arenda), so they need a longer stem.
    const min = end.startsWith('n') ? MIN_STEM + 1 : MIN_STEM;
    if (word.length - end.length >= min && word.endsWith(end)) return word.slice(0, -end.length);
  }
  return word;
}

export function stemWord(word: string): string {
  if (/\d/.test(word)) return word;
  let w = stripOne(word, CASE_ENDINGS);
  w = stripOne(w, PLURAL_ENDINGS);
  // "torpaqlari" → "torpaqlar" → "torpaq"; "inekler" → "inek".
  return w;
}

export interface QueryToken {
  /** As the user typed it (trimmed punctuation). */
  raw: string;
  /** normalizeText(raw). */
  norm: string;
  /** stemWord(norm). */
  stem: string;
}

export const MAX_QUERY_WORDS = 6;
const MIN_TOKEN_LENGTH = 2;

/** Splits on anything that is not a letter or digit; keeps every token (no de-duplication, no cap). */
export function rawTokens(text: string): string[] {
  return text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Normalised, stemmed, de-duplicated (by stem) query words; at most MAX_QUERY_WORDS. */
export function tokenize(text: string | undefined): QueryToken[] {
  if (!text) return [];
  const seen = new Set<string>();
  const out: QueryToken[] = [];
  for (const raw of rawTokens(text)) {
    const norm = normalizeText(raw);
    if (norm.length < MIN_TOKEN_LENGTH) continue;
    const stem = stemWord(norm);
    if (seen.has(stem)) continue;
    seen.add(stem);
    out.push({ raw, norm, stem });
    if (out.length === MAX_QUERY_WORDS) break;
  }
  return out;
}

/** The normalised whole query: the key for logging, caching and popular-search matching. */
export function normalizeQuery(text: string): string {
  return normalizeText(text).replace(/[^\p{L}\p{N}₼]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

/** pg_trgm's trigram set: each word padded with two leading and one trailing space. */
function trigrams(text: string): Set<string> {
  const set = new Set<string>();
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    const padded = `  ${word} `;
    for (let i = 0; i + 3 <= padded.length; i++) set.add(padded.slice(i, i + 3));
  }
  return set;
}

/** Same value as pg_trgm similarity(a, b) for the strings we compare (single folded words or phrases). */
export function trigramSimilarity(a: string, b: string): number {
  const ta = trigrams(a);
  const tb = trigrams(b);
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

export const hasCyrillic = (text: string) => /[Ѐ-ӿ]/.test(text);
