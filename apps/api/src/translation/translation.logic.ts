import { createHash } from 'node:crypto';

export const LANGS = ['az', 'ru'] as const;
export type Lang = (typeof LANGS)[number];

export const TRANSLATE_RATE_LIMIT = 60;
export const TRANSLATE_RATE_WINDOW_S = 3600;

/** Listing statuses under which comments are publicly visible (mirrors the engagement comments list). */
export const COMMENT_VISIBLE_LISTING_STATUSES = ['active', 'sold'] as const;

const LETTER = /\p{L}/gu;
const CYRILLIC_LETTER = /\p{Script=Cyrillic}/gu;

/**
 * Guesses AZ vs RU for user-written text. Azerbaijani is written in Latin script, Russian in Cyrillic;
 * mixed posts (Latin text with a few Russian words) stay 'az' unless Cyrillic dominates (>30% of letters).
 */
export function detectLang(text: string): Lang {
  const letters = text.match(LETTER)?.length ?? 0;
  if (letters === 0) return 'az';
  const cyrillic = text.match(CYRILLIC_LETTER)?.length ?? 0;
  return cyrillic / letters > 0.3 ? 'ru' : 'az';
}

/** Cache key component: sha256 of the exact source text (hex, 64 chars). */
export function sourceHash(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function otherLang(lang: Lang): Lang {
  return lang === 'az' ? 'ru' : 'az';
}

/** Stored lang columns are free varchar; anything unexpected falls back to detection. */
export function normalizeLang(stored: string | null | undefined, text: string): Lang {
  return stored === 'az' || stored === 'ru' ? stored : detectLang(text);
}

export function rateLimitKey(userId: string | undefined, ip: string | undefined): string {
  return userId ? `translate:rl:u:${userId}` : `translate:rl:ip:${ip ?? 'unknown'}`;
}

/** Distinct texts that need a translation; blank strings are returned as-is and never hit the provider. */
export function translatableTexts(texts: string[]): string[] {
  return [...new Set(texts.filter((t) => t.trim() !== ''))];
}

/** Maps every input back to its translation (by source hash), preserving order and blank inputs. */
export function assembleResults(texts: string[], translatedByHash: ReadonlyMap<string, string>): string[] {
  return texts.map((t) => {
    if (t.trim() === '') return t;
    const translated = translatedByHash.get(sourceHash(t));
    if (translated === undefined) throw new Error('translation missing for a requested text');
    return translated;
  });
}
