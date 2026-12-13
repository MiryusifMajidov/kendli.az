import { createHash } from 'node:crypto';

export const BAKU_TZ = 'Asia/Baku';

/** Comments are tagged 'ru' when more than 30% of their letters are Cyrillic. */
export function detectCommentLang(text: string): 'az' | 'ru' {
  let letters = 0;
  let cyrillic = 0;
  for (const ch of text) {
    if (!/\p{L}/u.test(ch)) continue;
    letters++;
    if (/\p{Script=Cyrillic}/u.test(ch)) cyrillic++;
  }
  return letters > 0 && cyrillic / letters > 0.3 ? 'ru' : 'az';
}

const bakuDayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: BAKU_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Calendar day in Baku as YYYY-MM-DD. */
export function bakuDay(at: Date): string {
  return bakuDayFormat.format(at);
}

/** The `n` calendar days ending with `lastDay` (inclusive), oldest first. */
export function lastNDays(lastDay: string, n: number): string[] {
  const end = Date.parse(`${lastDay}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(end - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

export interface ViewerIdentity {
  userId?: string;
  ip?: string;
  userAgent?: string;
}

/**
 * Anonymous, per-day viewer fingerprint. The salt rotates daily so hashes cannot be linked across
 * days, and the secret keeps them from being brute-forced back to an IP.
 */
export function viewerHash(viewer: ViewerIdentity, day: string, secret: string): string {
  const salt = createHash('sha256').update(`${secret}:viewer:${day}`).digest('hex');
  const identity = viewer.userId ? `u:${viewer.userId}` : `a:${viewer.ip ?? ''}|${viewer.userAgent ?? ''}`;
  return createHash('sha256').update(`${salt}:${identity}`).digest('hex');
}

export interface DailyCounts {
  views: number;
  phoneClicks: number;
  whatsappClicks: number;
  messages: number;
  shares: number;
}

export const ZERO_COUNTS: DailyCounts = { views: 0, phoneClicks: 0, whatsappClicks: 0, messages: 0, shares: 0 };

/** One entry per requested day, in order; days without a row are zero. */
export function fillDailySeries(
  days: string[],
  rows: ReadonlyArray<Partial<DailyCounts> & { day: string }>,
): Array<DailyCounts & { day: string }> {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return days.map((day) => {
    const r = byDay.get(day);
    return {
      day,
      views: r?.views ?? 0,
      phoneClicks: r?.phoneClicks ?? 0,
      whatsappClicks: r?.whatsappClicks ?? 0,
      messages: r?.messages ?? 0,
      shares: r?.shares ?? 0,
    };
  });
}

export type CommentDeletion = { allowed: false } | { allowed: true; byOwner: boolean };

/** The author may delete their comment; the listing owner may delete any comment on their listing. */
export function decideCommentDeletion(actorId: string, authorId: string, listingOwnerId: string): CommentDeletion {
  if (actorId === authorId) return { allowed: true, byOwner: false };
  if (actorId === listingOwnerId) return { allowed: true, byOwner: true };
  return { allowed: false };
}

export interface PageCursor {
  at: string;
  id: string;
}

export function encodeCursor(c: PageCursor): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

/** Returns null for anything that is not a cursor we issued. */
export function decodeCursor(raw: string): PageCursor | null {
  try {
    const v: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString());
    if (typeof v !== 'object' || v === null) return null;
    const { at, id } = v as Record<string, unknown>;
    if (typeof at !== 'string' || typeof id !== 'string' || Number.isNaN(Date.parse(at))) return null;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return { at, id };
  } catch {
    return null;
  }
}
