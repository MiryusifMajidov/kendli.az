/**
 * Browser-side client for GET /api/search/suggest (public, no token).
 * Contract: { suggestions: [{ text, kind, category?, typeId? }], didYouMean?, parsed? }.
 * When the endpoint is missing (404) or fails, falls back to listing-title matches from /search/listings.
 */

export type SuggestKind = "listing" | "type" | "popular" | "recent";
export type SuggestCategory = "land" | "machinery" | "market" | "service";

export interface Suggestion {
  text: string;
  kind: SuggestKind;
  category?: SuggestCategory;
  typeId?: number;
  /** Set for fallback listing matches: opens the listing directly. */
  href?: string;
}

export interface SuggestResponse {
  suggestions: Suggestion[];
  didYouMean?: string;
  parsed?: { districtId?: number; category?: string; priceMaxQ?: number; areaSot?: number };
}

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api";
const KINDS: SuggestKind[] = ["listing", "type", "popular", "recent"];
const CATEGORIES: SuggestCategory[] = ["land", "machinery", "market", "service"];

function clean(raw: unknown): Suggestion[] {
  if (!Array.isArray(raw)) return [];
  const out: Suggestion[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (typeof o.text !== "string" || !o.text.trim()) continue;
    const kind = KINDS.includes(o.kind as SuggestKind) ? (o.kind as SuggestKind) : "listing";
    const category = CATEGORIES.includes(o.category as SuggestCategory) ? (o.category as SuggestCategory) : undefined;
    const typeId = typeof o.typeId === "number" && Number.isInteger(o.typeId) && o.typeId > 0 ? o.typeId : undefined;
    out.push({ text: o.text.trim(), kind, category, typeId });
  }
  return out;
}

async function fallback(q: string, signal: AbortSignal): Promise<SuggestResponse> {
  const res = await fetch(`${BASE}/search/listings?${new URLSearchParams({ q, limit: "5" })}`, { signal });
  if (!res.ok) return { suggestions: [] };
  const body = (await res.json().catch(() => null)) as { items?: { id?: unknown; title?: unknown; category?: unknown }[] } | null;
  const seen = new Set<string>();
  const suggestions: Suggestion[] = [];
  for (const it of body?.items ?? []) {
    if (typeof it.title !== "string" || typeof it.id !== "string") continue;
    const key = it.title.trim().toLocaleLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      text: it.title.trim(),
      kind: "listing",
      category: CATEGORIES.includes(it.category as SuggestCategory) ? (it.category as SuggestCategory) : undefined,
      href: `/elan/${encodeURIComponent(it.id)}`,
    });
  }
  return { suggestions };
}

/** Never throws except on abort; an empty list means "nothing to suggest". */
export async function fetchSuggestions(q: string, lang: "az" | "ru", signal: AbortSignal): Promise<SuggestResponse> {
  try {
    const res = await fetch(`${BASE}/search/suggest?${new URLSearchParams({ q, lang })}`, { signal });
    if (res.ok) {
      const body = (await res.json()) as Record<string, unknown> | null;
      // A body that does not follow the contract is treated like a missing endpoint.
      if (!body || !Array.isArray(body.suggestions)) throw new Error("bad suggest body");
      const didYouMean = typeof body.didYouMean === "string" && body.didYouMean.trim() ? body.didYouMean.trim() : undefined;
      return { suggestions: clean(body.suggestions), didYouMean };
    }
  } catch (e) {
    if (signal.aborted) throw e;
  }
  try {
    return await fallback(q, signal);
  } catch (e) {
    if (signal.aborted) throw e;
    return { suggestions: [] };
  }
}
