import { EMPTY_DRAFT, type Category, type Draft } from "./model";

/** The id sent with a create request and the exact listing it was sent for. */
export interface Attempt {
  id: string;
  listing: string;
}

/** The same id for an unchanged retry, so a lost answer does not create a second listing; a new one once the form changed. */
export function nextAttempt(prev: Attempt | null, listing: string, newId: () => string): Attempt {
  return prev?.listing === listing ? prev : { id: newId(), listing };
}

export interface SavedDraft {
  step: number;
  draft: Draft;
  attempt: Attempt | null;
  /** Photo files cannot be stored: the seller has to choose them again. */
  photosLost: boolean;
}

const KEY = "post-draft";
const CATEGORIES: readonly Category[] = ["land", "machinery", "market", "service"];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isPoint = (v: unknown) => isObject(v) && typeof v.lat === "number" && typeof v.lng === "number";

export function encodeDraft(userId: string, step: number, draft: Draft, attempt: Attempt | null): string {
  return JSON.stringify({ userId, step, draft: { ...draft, photos: [] }, photos: draft.photos.length, attempt });
}

/** Null for another account's draft or anything unreadable. Fields an older version of the form did not save get their defaults. */
export function decodeDraft(raw: string | null, userId: string): SavedDraft | null {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "");
  } catch {
    return null;
  }
  if (!isObject(v) || v.userId !== userId || !isObject(v.draft)) return null;
  const from = v.draft;
  if (!CATEGORIES.includes(from.category as Category)) return null;

  const draft = { ...EMPTY_DRAFT } as Record<string, unknown>;
  for (const [key, empty] of Object.entries(EMPTY_DRAFT)) {
    if (typeof empty === "string" || typeof empty === "boolean") {
      if (typeof from[key] === typeof empty) draft[key] = from[key];
    }
  }
  draft.category = from.category;
  if (typeof from.typeId === "number") draft.typeId = from.typeId;
  if (typeof from.districtId === "number") draft.districtId = from.districtId;
  if (isPoint(from.location)) draft.location = from.location;
  if (Array.isArray(from.boundary) && from.boundary.every(isPoint)) draft.boundary = from.boundary;
  if (isObject(from.features)) draft.features = { ...EMPTY_DRAFT.features, ...from.features };

  const photosLost = typeof v.photos === "number" && v.photos > 0;
  const step = typeof v.step === "number" ? Math.min(4, Math.max(1, Math.trunc(v.step))) : 1;
  const a = v.attempt;
  return {
    step: photosLost ? Math.min(2, step) : step,
    draft: draft as unknown as Draft,
    attempt: isObject(a) && typeof a.id === "string" && typeof a.listing === "string" ? { id: a.id, listing: a.listing } : null,
    photosLost,
  };
}

// Storage can be full or switched off; the form then works without the safety net.
export function storeDraft(value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, value);
  } catch {}
}

export function readDraft(userId: string): SavedDraft | null {
  try {
    return decodeDraft(sessionStorage.getItem(KEY), userId);
  } catch {
    return null;
  }
}
