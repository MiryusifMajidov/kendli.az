import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { serverApi } from "@/lib/server/api";
import { absoluteUrl } from "@/components/marketing/site";

const STATIC_PAGES: { path: string; changeFrequency: "daily" | "monthly"; priority: number }[] = [
  { path: "/", changeFrequency: "monthly", priority: 1 },
  { path: "/elanlar", changeFrequency: "daily", priority: 0.9 },
  { path: "/elanlar?category=land", changeFrequency: "daily", priority: 0.8 },
  { path: "/elanlar?category=machinery", changeFrequency: "daily", priority: 0.8 },
  { path: "/elanlar?category=market", changeFrequency: "daily", priority: 0.8 },
  { path: "/elanlar?category=service", changeFrequency: "daily", priority: 0.8 },
  { path: "/haqqimizda", changeFrequency: "monthly", priority: 0.4 },
  { path: "/komek", changeFrequency: "monthly", priority: 0.4 },
  { path: "/qaydalar", changeFrequency: "monthly", priority: 0.3 },
  { path: "/mexfilik", changeFrequency: "monthly", priority: 0.3 },
  { path: "/hesab-silme", changeFrequency: "monthly", priority: 0.2 },
];

/** The search API caps a page at 40 items; 13 pages cover the newest 500 active listings. */
const LISTING_LIMIT = 500;
const PAGE_SIZE = 40;

interface SitemapListing {
  id: string;
  bumpedAt?: string | null;
}

type SearchPage = { items: SitemapListing[]; total: number };

function searchPage(page: number): Promise<SearchPage> {
  return serverApi<SearchPage>(`/search/listings?sort=newest&limit=${PAGE_SIZE}&page=${page}`, { auth: false, visitor: false });
}

async function newestListings(): Promise<SitemapListing[]> {
  // The first page tells how many active listings exist, so we only ask for the pages that have items.
  const first = await searchPage(1).catch(() => null);
  if (!first) return [];
  const pageCount = Math.min(Math.ceil(LISTING_LIMIT / PAGE_SIZE), Math.ceil(first.total / PAGE_SIZE));
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, i) =>
      searchPage(i + 2)
        .then((r) => r.items)
        // A missing page only shortens the sitemap.
        .catch(() => [] as SitemapListing[]),
    ),
  );
  const seen = new Set<string>();
  return [first.items, ...rest]
    .flat()
    .filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)))
    .slice(0, LISTING_LIMIT);
}

/** Static pages plus the newest listings. Cached for an hour so crawlers do not hit the API on every fetch. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");

  const listings = await newestListings();
  return [
    ...STATIC_PAGES.map((p) => ({ url: absoluteUrl(p.path), changeFrequency: p.changeFrequency, priority: p.priority })),
    ...listings.map((l) => ({
      url: absoluteUrl(`/elan/${encodeURIComponent(l.id)}`),
      ...(l.bumpedAt ? { lastModified: l.bumpedAt } : {}),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
