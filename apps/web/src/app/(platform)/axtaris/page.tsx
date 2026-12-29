import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ListingCard, type ListingCardData } from "@/components/ListingCard";
import { SearchCombobox } from "@/components/search/SearchCombobox";
import { serverApi } from "@/lib/server/api";
import { getLang, type Lang } from "@/i18n";
import { common } from "@/i18n/common";
import { fill, searchDicts, type SearchStrings } from "@/i18n/search";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Category = "land" | "machinery" | "market" | "service";

const CATEGORIES: Category[] = ["land", "machinery", "market", "service"];
const PAGE_SIZE = 24;
const MAX_PAGE = 50;
/** Below this many results a spelling correction from the suggest endpoint is tried. */
const FEW_RESULTS = 3;

export async function generateMetadata(): Promise<Metadata> {
  // The heading repeats the typed text, so results stay out of search engines; links to listings are still followed.
  return { title: searchDicts[await getLang()].metaTitle, robots: { index: false, follow: true } };
}

interface Page {
  items: ListingCardData[];
  total: number;
}

interface Params {
  q: string;
  category: Category | null;
  page: number;
  /** Set by "search for the original word anyway": no spelling correction. */
  exact: boolean;
}

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function parse(sp: Record<string, string | string[] | undefined>): Params {
  const q = (first(sp.q) ?? "").trim().replace(/\s+/g, " ").slice(0, 100);
  const cat = first(sp.category);
  const category = cat && (CATEGORIES as string[]).includes(cat) ? (cat as Category) : null;
  const n = Number.parseInt(first(sp.page) ?? "1", 10);
  const page = Number.isFinite(n) ? Math.min(Math.max(1, n), MAX_PAGE) : 1;
  return { q, category, page, exact: first(sp.exact) === "1" };
}

function href(p: Partial<Params> & { q: string }) {
  const qs = new URLSearchParams();
  if (p.q) qs.set("q", p.q);
  if (p.category) qs.set("category", p.category);
  if (p.exact) qs.set("exact", "1");
  if (p.page && p.page > 1) qs.set("page", String(p.page));
  const str = qs.toString();
  return `/axtaris${str ? `?${str}` : ""}`;
}

function fetchPage(q: string, category: Category | null, page: number): Promise<Page> {
  // smart=1: the server parses district/area/price words and corrects typos.
  const qs = new URLSearchParams({ limit: String(PAGE_SIZE), page: String(page), smart: "1" });
  if (q) qs.set("q", q);
  if (category) qs.set("category", category);
  return serverApi<Page>(`/search/listings?${qs}`, { auth: false });
}

/** didYouMean from the suggest contract; null when the endpoint is missing or fails. */
async function fetchDidYouMean(q: string, lang: Lang): Promise<string | null> {
  try {
    const r = await serverApi<{ didYouMean?: unknown }>(`/search/suggest?${new URLSearchParams({ q, lang })}`, {
      auth: false,
      // The correction is optional: a slow or missing endpoint must not hold the results back.
      signal: AbortSignal.timeout(1500),
    });
    const v = typeof r?.didYouMean === "string" ? r.didYouMean.trim() : "";
    return v && v.toLocaleLowerCase() !== q.toLocaleLowerCase() ? v : null;
  } catch {
    return null;
  }
}

export default function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <Search searchParams={searchParams} />
    </Suspense>
  );
}

async function Search({ searchParams }: { searchParams: SearchParams }) {
  const [sp, lang] = await Promise.all([searchParams, getLang()]);
  const p = parse(sp);
  const s = searchDicts[lang];
  const c = common[lang];
  const labels: Record<Category, string> = { land: c.land, machinery: c.machinery, market: c.market, service: c.services };
  const chips: { value: Category | null; label: string }[] = [{ value: null, label: s.all }, ...CATEGORIES.map((v) => ({ value: v, label: labels[v] }))];

  return (
    <div className="mx-auto max-w-[1100px]">
      <h1 className="mb-4 text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
        {p.q ? fill(s.resultsFor, { q: p.q }) : s.pageTitle}
      </h1>

      <SearchCombobox key={`${p.q}|${p.category ?? ""}`} s={s} lang={lang} categoryLabels={labels} defaultValue={p.q} category={p.category} autoFocus={!p.q} variant="page" />

      <nav aria-label={s.categories} className="-mx-4 mt-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <ul className="flex w-max gap-2">
          {chips.map((chip) => {
            const active = chip.value === p.category;
            return (
              <li key={chip.value ?? "all"}>
                <Link
                  href={href({ q: p.q, category: chip.value, exact: p.exact })}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex h-12 items-center rounded-full border-[1.5px] px-5 text-base font-semibold transition ${active ? "border-field bg-field text-white" : "border-line-strong bg-white text-ink hover:bg-field-soft"}`}
                >
                  {chip.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Suspense key={href(p)} fallback={<GridSkeleton label={s.loading} />}>
        <Results p={p} s={s} lang={lang} viewsLabel={c.views} negotiable={c.negotiable} />
      </Suspense>
    </div>
  );
}

async function Results({ p, s, lang, viewsLabel, negotiable }: { p: Params; s: SearchStrings; lang: Lang; viewsLabel: string; negotiable: string }) {
  if (!p.q && !p.category) {
    return (
      <div className="mt-6 rounded-[var(--radius-card)] border border-line bg-white px-6 py-10 text-center">
        <h2 className="text-xl font-extrabold">{s.startTitle}</h2>
        <p className="mx-auto mt-2 max-w-md text-base text-ink-2">{s.startText}</p>
      </div>
    );
  }

  let data: Page;
  let corrected: string | null = null;
  try {
    const [main, fix] = await Promise.all([
      fetchPage(p.q, p.category, p.page),
      p.q && !p.exact && p.page === 1 ? fetchDidYouMean(p.q, lang) : Promise.resolve(null),
    ]);
    data = main;
    if (fix && main.total < FEW_RESULTS) {
      const alt = await fetchPage(fix, p.category, 1).catch(() => null);
      if (alt && alt.total > main.total) {
        data = alt;
        corrected = fix;
      }
    }
  } catch {
    return (
      <div role="alert" className="mt-6 flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-white p-6">
        <p className="text-base text-ink-2">{s.loadError}</p>
        <Link href={href(p)} className="inline-flex h-12 items-center rounded-2xl border-[1.5px] border-line-strong bg-white px-5 font-bold hover:bg-ground">{s.retry}</Link>
      </div>
    );
  }

  const locale = lang === "ru" ? "ru-RU" : "az-AZ";
  // Pages of a corrected search continue with the corrected word.
  const effective: Params = corrected ? { ...p, q: corrected, exact: false } : p;
  const lastPage = Math.min(MAX_PAGE, Math.max(1, Math.ceil(data.total / PAGE_SIZE)));

  const notice = corrected && (
    <p className="mt-5 rounded-2xl bg-wheat/25 p-4 text-base text-ink">
      {fill(s.didYouMean, { q: p.q, fixed: corrected })}{" "}
      <Link href={href({ q: p.q, category: p.category, exact: true })} className="font-bold text-field underline underline-offset-2">
        {fill(s.searchOriginal, { q: p.q })}
      </Link>
    </p>
  );

  if (data.items.length === 0) {
    return (
      <>
        {notice}
        <div className="mt-6 rounded-[var(--radius-card)] border border-line bg-white px-6 py-10">
          <div className="mx-auto flex max-w-lg flex-col items-center text-center">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M8 11h6" /></svg>
            <h2 className="mt-3 text-xl font-extrabold">{s.emptyTitle}</h2>
            {p.q && <p className="mt-2 text-base text-ink-2">{fill(s.emptyText, { q: p.q })}</p>}
            <ul className="mt-4 flex list-disc flex-col gap-2 pl-5 text-left text-base text-ink-2">
              <li>{s.tipSpelling}</li>
              <li>{s.tipShorter}</li>
              <li>{s.tipCategory}</li>
            </ul>
            <Link href="/elanlar" className="mt-6 inline-flex h-12 items-center rounded-2xl bg-field px-6 text-base font-bold text-white hover:bg-field-dark">{s.tipBrowse}</Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="mt-5">
      {notice}
      <p aria-live="polite" className="mb-3 mt-4 text-base font-semibold text-ink-2">
        {data.total === 1 ? s.resultCountOne : fill(s.resultCount, { n: data.total.toLocaleString(locale) })}
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {data.items.map((item) => (
          <li key={item.id}><ListingCard item={item} viewsLabel={viewsLabel} negotiable={negotiable} lang={lang} /></li>
        ))}
      </ul>
      {lastPage > 1 && <Pagination current={effective.page} last={lastPage} hrefFor={(n) => href({ ...effective, page: n })} s={s} />}
    </div>
  );
}

/** Previous / numbered / next links; a window of pages around the current one plus the first and last. */
function Pagination({ current, last, hrefFor, s }: { current: number; last: number; hrefFor: (n: number) => string; s: SearchStrings }) {
  const pages = new Set([1, last, current - 1, current, current + 1].filter((n) => n >= 1 && n <= last));
  const list = [...pages].sort((a, b) => a - b);
  const box = "inline-flex h-12 min-w-12 items-center justify-center rounded-2xl border-[1.5px] px-4 text-base font-bold";
  const idle = `${box} border-line-strong bg-white text-ink hover:bg-ground`;
  return (
    <nav aria-label={s.pagination} className="mt-8 flex flex-wrap items-center justify-center gap-2">
      {current > 1 && <Link href={hrefFor(current - 1)} rel="prev" className={idle}>← {s.prev}</Link>}
      {list.map((n, i) => (
        <span key={n} className="contents">
          {i > 0 && n - list[i - 1] > 1 && <span aria-hidden="true" className="px-1 text-muted">…</span>}
          {n === current ? (
            <span aria-current="page" aria-label={fill(s.pageN, { n })} className={`${box} border-field bg-field text-white`}>{n}</span>
          ) : (
            <Link href={hrefFor(n)} aria-label={fill(s.pageN, { n })} className={idle}>{n}</Link>
          )}
        </span>
      ))}
      {current < last && <Link href={hrefFor(current + 1)} rel="next" className={idle}>{s.next} →</Link>}
    </nav>
  );
}

function GridSkeleton({ label }: { label?: string }) {
  return (
    <div className="mt-5" role="status" aria-label={label}>
      <div className="mb-3 h-6 w-40 animate-pulse rounded-lg bg-line" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
            <div className="aspect-[4/3] animate-pulse bg-line" />
            <div className="flex flex-col gap-2 p-3.5">
              <div className="h-5 w-2/3 animate-pulse rounded bg-line" />
              <div className="h-4 w-full animate-pulse rounded bg-line" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SearchSkeleton() {
  return (
    <div className="mx-auto max-w-[1100px]" aria-busy="true">
      <div className="mb-4 h-9 w-56 animate-pulse rounded-xl bg-line" />
      <div className="h-16 w-full animate-pulse rounded-2xl bg-line" />
      <div className="mt-4 flex gap-2">
        {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-12 w-24 animate-pulse rounded-full bg-line" />)}
      </div>
      <GridSkeleton />
    </div>
  );
}
