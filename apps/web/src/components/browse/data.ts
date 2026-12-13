import "server-only";
import type { ListingCardData } from "@/components/ListingCard";
import { serverApi } from "@/lib/server/api";
import type { Lang } from "@/i18n";
import { searchApiQuery, type Filters } from "./params";

export const PAGE_SIZE = 24;

export interface District {
  id: number;
  name: string;
  kind: "city" | "rayon";
}

export interface SearchResult {
  items: ListingCardData[];
  total: number;
}

export interface SavedSearch {
  id: string;
  label: string;
  query: unknown;
  createdAt: string;
}

export async function getDistricts(lang: Lang): Promise<District[]> {
  return serverApi<District[]>(`/geo/districts?lang=${lang}`, { auth: false }).catch(() => []);
}

/** Largest page the API serves; fetching in these chunks keeps "?page=N" to as few requests as possible. */
const API_MAX_LIMIT = 40;

/**
 * Loads the first f.page × PAGE_SIZE results so "Daha çox göstər" (?page=N) keeps the earlier results on
 * screen and a shared link shows the same list. Throws when the API fails.
 */
export async function searchListings(f: Filters): Promise<SearchResult> {
  const wanted = f.page * PAGE_SIZE;
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(wanted / API_MAX_LIMIT) }, (_, i) =>
      serverApi<{ items: ListingCardData[]; total: number }>(`/search/listings?${searchApiQuery(f, i + 1, API_MAX_LIMIT)}`, { auth: false }),
    ),
  );
  const seen = new Set<string>();
  const items = pages
    .flatMap((p) => p.items)
    .filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)))
    .slice(0, wanted);
  return { items, total: pages[0]?.total ?? 0 };
}
