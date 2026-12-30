import { z } from 'zod';
import type { Role } from '../common/roles.guard.js';
import { BANNED_WORDS, FlagCodes, PRICE_LIMITS, type BannedWordGroup } from './moderation.constants.js';

export interface FlagHit {
  code: string;
  detail: string;
}

const AZ_FOLD: Record<string, string> = { ə: 'e', ı: 'i', ö: 'o', ü: 'u', ğ: 'g', ş: 's', ç: 'c', ё: 'е' };

/**
 * Lowercases and folds Azerbaijani letters to their Latin base (ə→e, ı→i, ö→o, ü→u, ğ→g, ş→s, ç→c).
 * Both "I" and "İ" become "i" first because default lowercasing turns "İ" into "i" plus a combining dot.
 */
export function foldText(text: string): string {
  return text
    .replace(/[İI]/g, 'i')
    .toLowerCase()
    .replace(/[əıöüğşçё]/g, (ch) => AZ_FOLD[ch]);
}

/** Key used to group "Digər" texts: folded, trimmed, inner whitespace collapsed. */
export function normalizeOtherText(text: string): string {
  return foldText(text).trim().replace(/\s+/g, ' ');
}

const LETTER_OR_DIGIT = '[\\p{L}\\p{N}]';
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Builds a whole-word matcher; a trailing "*" in the entry allows any word ending. */
export function compileBannedEntry(entry: string): RegExp {
  const prefix = entry.endsWith('*');
  const words = normalizeOtherText(prefix ? entry.slice(0, -1) : entry).split(' ').map(escapeRegex);
  const body = words.join('\\s+') + (prefix ? `${LETTER_OR_DIGIT}*` : '');
  // \b is ASCII-only in JS, so word boundaries are spelled out with Unicode classes for Cyrillic.
  return new RegExp(`(?<!${LETTER_OR_DIGIT})${body}(?!${LETTER_OR_DIGIT})`, 'u');
}

export type BannedWordList = Readonly<Record<BannedWordGroup, readonly string[]>>;

export function createBannedWordMatcher(list: BannedWordList = BANNED_WORDS) {
  const compiled = (Object.keys(list) as BannedWordGroup[]).flatMap((group) =>
    list[group].map((entry) => ({ group, entry: entry.replace(/\*$/, ''), re: compileBannedEntry(entry) })),
  );
  /** Returns the matched entries per group; groups without hits are omitted. */
  return (text: string): Partial<Record<BannedWordGroup, string[]>> => {
    const folded = foldText(text);
    const hits: Partial<Record<BannedWordGroup, string[]>> = {};
    for (const { group, entry, re } of compiled) {
      if (re.test(folded)) (hits[group] ??= []).push(entry);
    }
    return hits;
  };
}

const BANNED_FLAG_CODE: Record<BannedWordGroup, string> = {
  scam: FlagCodes.BannedScam,
  offensive: FlagCodes.BannedOffensive,
};

export function bannedWordFlags(hits: Partial<Record<BannedWordGroup, string[]>>): FlagHit[] {
  return (Object.entries(hits) as [BannedWordGroup, string[]][]).map(([group, words]) => ({
    code: BANNED_FLAG_CODE[group],
    detail: words.join(', ').slice(0, 300),
  }));
}

export interface PriceCheckInput {
  category: string;
  dealType: string;
  unit: string | null;
  quantity: number | null;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
}

/** Land price normalised to qəpik per sot, or null when it cannot be derived. */
export function landPricePerSotQ(p: PriceCheckInput): number | null {
  const sotPerUnit = p.unit === 'sot' ? 1 : p.unit === 'ha' ? 100 : null;
  if (sotPerUnit === null) return null;
  if (p.priceUnitQ !== null) return p.priceUnitQ / sotPerUnit;
  if (p.priceTotalQ !== null && p.quantity) return p.priceTotalQ / (p.quantity * sotPerUnit);
  return null;
}

export function priceAnomalyFlags(p: PriceCheckInput): FlagHit[] {
  const flags: FlagHit[] = [];
  if (p.category === 'land') {
    const perSot = landPricePerSotQ(p);
    // The lower limit is a sale price; renting land for less than that is normal.
    if (perSot !== null && p.dealType !== 'rent' && perSot < PRICE_LIMITS.landMinPerSotQ) {
      flags.push({ code: FlagCodes.LandPriceTooLow, detail: `${Math.round(perSot)} qəpik/sot` });
    } else if (perSot !== null && perSot > PRICE_LIMITS.landMaxPerSotQ) {
      flags.push({ code: FlagCodes.LandPriceTooHigh, detail: `${Math.round(perSot)} qəpik/sot` });
    }
  }
  if (p.priceTotalQ !== null && p.priceTotalQ > PRICE_LIMITS.maxTotalQ) {
    flags.push({ code: FlagCodes.TotalPriceTooHigh, detail: `${p.priceTotalQ} qəpik` });
  }
  return flags;
}

export interface OtherGroup {
  normalizedText: string;
  count: number;
  sampleTexts: string[];
  sampleListingIds: string[];
}

/** Groups "Digər" listings by normalized text, largest groups first. */
export function groupOtherTexts(rows: { id: string; otherText: string }[], sampleSize = 5): OtherGroup[] {
  const groups = new Map<string, OtherGroup>();
  for (const row of rows) {
    const key = normalizeOtherText(row.otherText);
    if (!key) continue;
    let g = groups.get(key);
    if (!g) {
      g = { normalizedText: key, count: 0, sampleTexts: [], sampleListingIds: [] };
      groups.set(key, g);
    }
    g.count++;
    const text = row.otherText.trim();
    if (g.sampleTexts.length < sampleSize && !g.sampleTexts.includes(text)) g.sampleTexts.push(text);
    if (g.sampleListingIds.length < sampleSize) g.sampleListingIds.push(row.id);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || a.normalizedText.localeCompare(b.normalizedText));
}

const ROLE_RANK: Record<Role, number> = { user: 0, moderator: 1, admin: 2 };

export const isPromotion = (from: Role, to: Role) => ROLE_RANK[to] > ROLE_RANK[from];

export const isUuid = (text: string) => z.uuid().safeParse(text).success;

export type ReportTargetType = 'listing' | 'comment' | 'user' | 'message';
export type UpheldAction = 'reject_listing' | 'delete_comment' | 'block_user' | 'none';

/** What an upheld report does to its target. Messages are only recorded against the sender. */
export function upheldAction(targetType: ReportTargetType): UpheldAction {
  switch (targetType) {
    case 'listing': return 'reject_listing';
    case 'comment': return 'delete_comment';
    case 'user': return 'block_user';
    case 'message': return 'none';
  }
}

/**
 * Keyset cursor (timestamp + id) shared by the moderator lists. t stays ISO text so the microseconds
 * Postgres stores survive the round trip (see keyset.ts).
 */
const CursorShape = z.object({ t: z.iso.datetime(), id: z.uuid() });
export type Cursor = z.infer<typeof CursorShape>;

export const encodeCursor = (c: Cursor) => Buffer.from(JSON.stringify({ t: c.t, id: c.id })).toString('base64url');

export function decodeCursor(raw: string): Cursor | null {
  try {
    const parsed = CursorShape.safeParse(JSON.parse(Buffer.from(raw, 'base64url').toString()));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type VerificationImageSide = 'front' | 'selfie';

/** Object key of one side of a verification request; only private/ keys are ever streamed. */
export function verificationImageKey(
  row: { frontKey: string; selfieKey: string },
  side: VerificationImageSide,
): string | null {
  const key = side === 'front' ? row.frontKey : row.selfieKey;
  return key.startsWith('private/') ? key : null;
}
