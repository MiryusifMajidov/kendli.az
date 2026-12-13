export const MARKETING_PUSH_DAILY_LIMIT = 5;

/** Azerbaijan has stayed on UTC+4 without daylight saving since 2016, so a fixed offset is exact. */
const BAKU_OFFSET_MS = 4 * 60 * 60 * 1000;

/** YYYY-MM-DD of the calendar day in Baku at the given instant. */
export function bakuDay(now: Date): string {
  return new Date(now.getTime() + BAKU_OFFSET_MS).toISOString().slice(0, 10);
}

export function marketingCapKey(userId: string, now: Date): string {
  return `push:marketing:${userId}:${bakuDay(now)}`;
}

/** Seconds until the next Baku midnight, plus a small margin so the key outlives the day it counts. */
export function secondsUntilBakuMidnight(now: Date): number {
  const local = now.getTime() + BAKU_OFFSET_MS;
  const dayMs = 24 * 60 * 60 * 1000;
  const remaining = dayMs - (local % dayMs);
  return Math.ceil(remaining / 1000) + 60;
}
