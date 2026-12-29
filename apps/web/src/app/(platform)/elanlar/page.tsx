import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ListingCard } from "@/components/ListingCard";
import { buttonClass } from "@/components/ui/Button";
import { FilterForm } from "@/components/browse/FilterForm";
import { FilterSheet } from "@/components/browse/FilterSheet";
import { SortSelect } from "@/components/browse/SortSelect";
import { BellIcon, SaveSearchButton } from "@/components/browse/SaveSearchButton";
import { GridSkeleton, MapIcon } from "@/components/browse/parts";
import { LoadMoreLink } from "@/components/browse/LoadMoreLink";
import { getDistricts, searchListings, type SearchResult } from "@/components/browse/data";
import { activeFilterCount, browseHref, CATEGORIES, filtersToParams, hasAnyFilter, parseFilters, type Category, type Filters } from "@/components/browse/params";
import { categoryHeading, savedSearchLabel } from "@/components/browse/summary";
import { getSession } from "@/lib/server/session";
import { getLang, t, type Lang } from "@/i18n";
import { browse, fill, type BrowseStrings } from "@/i18n/browse";
import { common } from "@/i18n/common";

/** One address per category for search engines: filters, sorting and "load more" pages point to it. */
export async function generateMetadata({ searchParams }: PageProps<"/elanlar">): Promise<Metadata> {
  const [sp, s] = await Promise.all([searchParams, t(browse)]);
  const { q, category } = parseFilters(sp);
  const title = category ? categoryHeading(s, category) : s.metaTitle;
  const description = category && { land: s.metaDescLand, machinery: s.metaDescMachinery, market: s.metaDescMarket, service: s.metaDescService }[category];
  return {
    title,
    ...(description ? { description } : {}),
    // The heading repeats the typed text, so text searches stay out of search engines.
    ...(q ? { robots: { index: false, follow: true } } : { alternates: { canonical: category ? `/elanlar?category=${category}` : "/elanlar" } }),
  };
}

export default function ListingsPage({ searchParams }: PageProps<"/elanlar">) {
  return (
    <Suspense fallback={<BrowseSkeleton />}>
      <Browse searchParams={searchParams} />
    </Suspense>
  );
}

function BrowseSkeleton() {
  return (
    <div>
      <div className="mb-5 h-9 w-64 animate-pulse rounded-xl bg-line" />
      <div className="mb-6 h-12 w-full max-w-xl animate-pulse rounded-2xl bg-line" />
      <GridSkeleton />
    </div>
  );
}

/** Category tabs keep the text and general filters; unit, area and feature filters belong to one category. */
function tabHref(f: Filters, category: Category | undefined) {
  return browseHref({ q: f.q, category, dealType: f.dealType, districtId: f.districtId, priceMin: f.priceMin, priceMax: f.priceMax, features: [], sort: f.sort === "unit_price_asc" ? "newest" : f.sort, page: 1 });
}

async function Browse({ searchParams }: { searchParams: PageProps<"/elanlar">["searchParams"] }) {
  const [sp, s, c, lang] = await Promise.all([searchParams, t(browse), t(common), getLang()]);
  const filters = parseFilters(sp);
  const [districts, session] = await Promise.all([getDistricts(lang), getSession()]);
  const queryString = filtersToParams(filters, { page: 1 }).toString();
  const resultsKey = queryString;
  const districtName = districts.find((d) => d.id === filters.districtId)?.name;
  const heading = categoryHeading(s, filters.category);
  const tabs: { value: Category | undefined; label: string }[] = [
    { value: undefined, label: c.all },
    ...CATEGORIES.map((cat) => ({ value: cat, label: cat === "service" ? c.services : c[cat] })),
  ];
  const districtOptions = districts.map((d) => ({ id: d.id, name: d.name }));
  const loginHref = `/giris?next=${encodeURIComponent(`/elanlar${queryString ? `?${queryString}` : ""}`)}`;

  return (
    <div>
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
        {heading}
        {filters.q && <span className="block text-lg font-semibold text-ink-2 sm:text-xl">{s.resultsFor}: “{filters.q}”</span>}
      </h1>

      <nav aria-label={s.categoriesLabel} className="-mx-4 mt-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <ul className="flex w-max gap-2">
          {tabs.map((tab) => {
            const active = tab.value === filters.category;
            return (
              <li key={tab.value ?? "all"}>
                <Link
                  href={tabHref(filters, tab.value)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold transition ${active ? "border-field bg-field text-white" : "border-line-strong bg-white text-ink hover:bg-field-soft"}`}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-6 grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside aria-label={s.filtersTitle} className="hidden lg:block">
          <div className="sticky top-[148px] max-h-[calc(100dvh-164px)] overflow-y-auto rounded-[var(--radius-card)] border border-line bg-white p-5">
            <h2 className="mb-4 text-xl font-extrabold">{s.filtersTitle}</h2>
            <FilterForm key={queryString} s={s} districts={districtOptions} filters={filters} />
          </div>
        </aside>

        <section aria-labelledby="browse-results-title" className="min-w-0">
          <h2 id="browse-results-title" className="sr-only">{heading}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="lg:hidden">
              <FilterSheet key={queryString} s={s} districts={districtOptions} filters={filters} activeCount={activeFilterCount(filters)} />
            </div>
            <SortSelect s={s} filters={filters} />
            <Link href={`/elanlar/xerite${queryString ? `?${queryString}` : ""}`} className={buttonClass("secondary", "md", "ml-auto h-12")}>
              <MapIcon />
              {s.onMap}
            </Link>
          </div>

          {hasAnyFilter(filters) && (
            <div className="mt-4">
              {session ? (
                <SaveSearchButton key={queryString} s={s} queryString={queryString} label={savedSearchLabel(filters, s, districtName)} />
              ) : (
                <Link href={loginHref} className={buttonClass("secondary", "md")}>
                  <BellIcon />
                  {s.saveSearch}
                </Link>
              )}
            </div>
          )}

          <Suspense key={resultsKey} fallback={<GridSkeleton label={s.loading} withCount />}>
            <Results filters={filters} s={s} lang={lang} viewsLabel={c.views} negotiable={c.negotiable} loadError={c.loadError} retry={c.retry} />
          </Suspense>
        </section>
      </div>
    </div>
  );
}

async function Results({ filters, s, lang, viewsLabel, negotiable, loadError, retry }: { filters: Filters; s: BrowseStrings; lang: Lang; viewsLabel: string; negotiable: string; loadError: string; retry: string }) {
  let data: SearchResult;
  try {
    data = await searchListings(filters);
  } catch {
    return (
      <div role="alert" className="mt-6 flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-white p-6">
        <p className="text-base text-ink-2">{loadError}</p>
        <Link href={browseHref(filters)} className={buttonClass("secondary")}>{retry}</Link>
      </div>
    );
  }

  if (data.items.length === 0) {
    return (
      <div className="mt-6 flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-line bg-white px-6 py-12 text-center">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M8 11h6" /></svg>
        <h3 className="text-xl font-extrabold">{s.noResultsTitle}</h3>
        <p className="max-w-md text-base text-ink-2">{s.noResultsText}</p>
        {(filters.q || activeFilterCount(filters) > 0) && (
          <Link href={browseHref({ category: filters.category, features: [], sort: "newest", page: 1 })} className={buttonClass("primary", "md", "mt-2")}>{s.clearFilters}</Link>
        )}
      </div>
    );
  }

  const canLoadMore = data.items.length < data.total && filters.page < 50;
  return (
    <div className="mt-5">
      <p aria-live="polite" className="mb-3 text-base font-semibold text-ink-2">{fill(s.resultCount, { n: data.total.toLocaleString(lang === "ru" ? "ru-RU" : "az-AZ") })}</p>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {data.items.map((item) => (
          <li key={item.id}><ListingCard item={item} viewsLabel={viewsLabel} negotiable={negotiable} lang={lang} /></li>
        ))}
      </ul>
      {canLoadMore && (
        <div className="mt-8 flex justify-center">
          <LoadMoreLink href={browseHref(filters, { page: filters.page + 1 })} label={s.loadMore} pendingLabel={s.loadingMore} />
        </div>
      )}
    </div>
  );
}
