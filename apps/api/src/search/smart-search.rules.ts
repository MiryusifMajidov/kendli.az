import { createBannedWordMatcher } from '../moderation/moderation.rules.js';
import {
  hasCyrillic, normalizeQuery, normalizeText, rawTokens, stemWord, tokenize, trigramSimilarity, type QueryToken,
} from './search.normalize.js';
import { expandWord, type ListingCategory } from './synonyms.js';
import type { ParsedQuery } from './query-parser.js';
import type { SearchQueryInput } from './search.dto.js';

/** One query word and everything it may match, as regex patterns over the normalised listing text. */
export interface TextTerm {
  /** Word-start pattern of the user's own stem; a hit ranks highest. */
  exact: string;
  /** Word-start patterns of curated synonyms (other languages, spellings). */
  synonyms: string[];
  /** Synonyms reached only through an approximate (typo) dictionary match; they rank like a typo. */
  typoSynonyms?: string[];
  /** Stem compared with pg_trgm word similarity for typos; absent for very short words. */
  fuzzy?: string;
}

/** Below this a typo match is mostly noise ("ot" would resemble half the dictionary). */
export const FUZZY_MIN_LENGTH = 4;
/** pg_trgm word_similarity threshold used for typo matching ("traktr" ↔ "traktor" is about 0.5). */
export const FUZZY_THRESHOLD = 0.4;

/** Stems this short match only as a whole word plus grammatical endings ("bal" must not hit "balqabaq"). */
export const SHORT_STEM_LENGTH = 3;
const SHORT_STEM_ENDINGS =
  '(?:lar|ler)?(?:ndan|nden|dan|den|tan|ten|nda|nde|nin|nun|ni|nu|ya|ye|da|de|ta|te|om|ov|i|u|a|e|y)?';

/**
 * Escapes a normalised stem for a PostgreSQL ARE and anchors it at a word start. A stem of at most
 * SHORT_STEM_LENGTH letters must also end the word after optional endings, so "bal" (honey) finds
 * "bal", "balı", "ballar" but not "balqabaq" (pumpkin), and "nar" not "narıncı".
 */
export function wordStartPattern(stem: string): string {
  const body = stem.replace(/[\\^$.|?*+()[\]{}]/g, (ch) => `\\${ch}`).replace(/ /g, '\\s+');
  return stem.length <= SHORT_STEM_LENGTH ? `\\m${body}${SHORT_STEM_ENDINGS}\\M` : `\\m${body}`;
}

export function textTermFor(token: QueryToken): TextTerm {
  const { synonyms, fuzzySynonyms } = expandWord(token.stem, token.norm);
  return {
    exact: wordStartPattern(token.stem),
    synonyms: synonyms.map(wordStartPattern),
    ...(fuzzySynonyms.length ? { typoSynonyms: fuzzySynonyms.map(wordStartPattern) } : {}),
    fuzzy: token.stem.length >= FUZZY_MIN_LENGTH && !/^\d+$/.test(token.stem) ? token.stem : undefined,
  };
}

export function buildTextTerms(q: string | undefined): TextTerm[] {
  return tokenize(q).map(textTermFor);
}

// ── Suggestions ──

export type SuggestionKind = 'listing' | 'type' | 'popular' | 'recent';

export interface Suggestion {
  text: string;
  kind: SuggestionKind;
  category?: ListingCategory;
  typeId?: number;
}

export interface SuggestionCandidate extends Suggestion {
  /** Similarity to the query (1 for prefix hits); orders within the same tier. */
  score: number;
  /** Popular-query count or similar weight; breaks ties. */
  weight?: number;
}

export const MAX_SUGGESTIONS = 8;
const KIND_ORDER: Record<SuggestionKind, number> = { type: 0, popular: 1, listing: 2, recent: 3 };

/** True when the normalised text, or one of its words, starts with the normalised query. */
export function isPrefixMatch(text: string, qNorm: string): boolean {
  if (!qNorm) return false;
  const n = normalizeQuery(text);
  return n.startsWith(qNorm) || n.split(' ').some((w) => w.startsWith(qNorm));
}

/**
 * Prefix hits first, then by kind (type, popular, listing) and score; de-duplicated by normalised
 * text keeping the better-ranked entry; at most MAX_SUGGESTIONS.
 */
export function mergeSuggestions(candidates: SuggestionCandidate[], qNorm: string, limit = MAX_SUGGESTIONS): Suggestion[] {
  const ranked = candidates
    .filter((c) => c.text.trim())
    .map((c) => ({ c, prefix: isPrefixMatch(c.text, qNorm) }))
    .sort(
      (a, b) =>
        Number(b.prefix) - Number(a.prefix) ||
        KIND_ORDER[a.c.kind] - KIND_ORDER[b.c.kind] ||
        b.c.score - a.c.score ||
        (b.c.weight ?? 0) - (a.c.weight ?? 0) ||
        a.c.text.length - b.c.text.length,
    );
  const seen = new Set<string>();
  const out: Suggestion[] = [];
  for (const { c } of ranked) {
    const key = normalizeQuery(c.text);
    if (seen.has(key)) continue;
    seen.add(key);
    const s: Suggestion = { text: c.text.trim(), kind: c.kind };
    if (c.category) s.category = c.category;
    if (c.typeId !== undefined) s.typeId = c.typeId;
    out.push(s);
    if (out.length === limit) break;
  }
  return out;
}

// ── Did you mean ──

export interface TermCandidate {
  /** normalizeText of the term. */
  norm: string;
  /** What to suggest. */
  display: string;
  /** Higher wins ties (popular count). */
  weight?: number;
  /** A known misspelling of display: an exact hit is corrected rather than accepted. */
  typo?: boolean;
}

export const DID_YOU_MEAN_THRESHOLD = 0.4;

/** Lexicographic comparison; similarities within 1e-9 count as equal. */
function compareRanks(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    const d = a[i]! - b[i]!;
    if (Math.abs(d) > 1e-9) return d;
  }
  return 0;
}

/**
 * Closest known term for one word, or null when the word is itself known or nothing is close enough.
 * Ties prefer the script the user typed in (Cyrillic query → Cyrillic suggestion), then weight.
 */
export function closestTerm(raw: string, candidates: readonly TermCandidate[]): TermCandidate | null {
  const norm = normalizeText(raw);
  if (norm.length < 3) return null;
  const stem = stemWord(norm);
  const known = (c: TermCandidate) => c.norm === norm || stemWord(c.norm) === stem;
  if (candidates.some((c) => !c.typo && known(c))) return null;
  const typo = candidates.find((c) => c.typo && c.norm === norm);
  if (typo) return typo;

  const cyr = hasCyrillic(raw);
  const rank = (c: TermCandidate, sim: number) => [sim, hasCyrillic(c.display) === cyr ? 1 : 0, c.weight ?? 0];
  let best: { c: TermCandidate; r: number[] } | null = null;
  for (const c of candidates) {
    if (c.typo) continue;
    const sim = trigramSimilarity(norm, c.norm);
    if (sim < DID_YOU_MEAN_THRESHOLD) continue;
    const r = rank(c, sim);
    if (!best || compareRanks(r, best.r) > 0) best = { c, r };
  }
  return best?.c ?? null;
}

/** Misspelt words of text mapped to their correction (raw word → suggested term). */
export function corrections(text: string, candidates: readonly TermCandidate[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const w of rawTokens(text)) {
    if (/\d/.test(w) || out.has(w)) continue;
    const hit = closestTerm(w, candidates);
    if (hit && normalizeText(hit.display) !== normalizeText(w)) out.set(w, hit.display);
  }
  return out;
}

/** Replaces whole words of q (as typed) by their corrections; null when nothing changes. */
export function applyCorrections(q: string, fixes: ReadonlyMap<string, string>): string | null {
  if (!fixes.size) return null;
  const out = q.replace(/[\p{L}\p{N}]+/gu, (w) => fixes.get(w) ?? w).trim().replace(/\s+/g, ' ');
  return out === q.trim().replace(/\s+/g, ' ') ? null : out;
}

/** Corrects every misspelt word of the query; null when nothing changes. */
export function correctQuery(q: string, candidates: readonly TermCandidate[]): string | null {
  return applyCorrections(q, corrections(q, candidates));
}

// ── Popular-search logging ──

export const LOG_MIN_LENGTH = 2;
export const LOG_MAX_LENGTH = 60;

const matchBanned = createBannedWordMatcher();

/** Why a query is not stored, or null when it may be. Keeps phone numbers, links and abuse out. */
export function logRejection(q: string): string | null {
  const text = q.trim().replace(/\s+/g, ' ');
  if (text.length < LOG_MIN_LENGTH) return 'too_short';
  if (text.length > LOG_MAX_LENGTH) return 'too_long';
  if (normalizeQuery(text).replace(/\s/g, '').length < LOG_MIN_LENGTH) return 'too_short';
  // 7+ digits in a row, allowing the separators people type in phone numbers: "050 555 12 34".
  if (/\d(?:[\s().+-]*\d){6,}/.test(text)) return 'phone_like';
  if (/https?:|www\.|\.(?:az|com|ru|net|org|info|me|io)\b|@/i.test(text)) return 'url';
  if (Object.keys(matchBanned(text)).length) return 'banned';
  return null;
}

/** What is shown to other users: trimmed, single spaces. */
export function displayQuery(q: string): string {
  return q.trim().replace(/\s+/g, ' ').slice(0, LOG_MAX_LENGTH);
}

// ── Smart query → filters ──

/**
 * Applies what parseQuery understood to a search, leaving every explicit filter as sent: a parsed value
 * is used only where the client set nothing, and never where it would contradict an explicit filter.
 * The remaining words become the free text. An area means "at least that many sot".
 */
export function applyParsedQuery(q: SearchQueryInput, parsed: ParsedQuery, text: string): SearchQueryInput {
  const out: SearchQueryInput = { ...q, q: text.trim() || undefined };
  const explicitCategory = q.category;
  if (parsed.districtId !== undefined) out.districtId ??= parsed.districtId;
  if (parsed.priceMaxQ !== undefined && q.priceMax === undefined) {
    const manat = parsed.priceMaxQ / 100;
    if (q.priceMin === undefined || q.priceMin <= manat) out.priceMax = manat;
  }
  const areaAllowed = !explicitCategory || explicitCategory === 'land';
  if (parsed.areaSot !== undefined && areaAllowed && q.areaMinSot === undefined && q.areaMaxSot === undefined) {
    out.areaMinSot = parsed.areaSot;
  }
  if (parsed.category !== undefined && !explicitCategory && q.typeId === undefined) {
    // Land-only filters (area, features) already force land; a different parsed category would contradict them.
    const landOnly = out.areaMinSot !== undefined || out.areaMaxSot !== undefined || (out.features?.length ?? 0) > 0;
    if (!landOnly || parsed.category === 'land') out.category = parsed.category;
  }
  return out;
}
