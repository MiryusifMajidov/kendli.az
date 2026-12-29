import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { priceLabels } from "@sifte/shared";
import { serverApi } from "@/lib/server/api";
import { getClientConfig } from "@/lib/server/config";
import { getSession } from "@/lib/server/session";
import { listingStrings } from "@/components/listing/strings";
import { Feed } from "@/components/listing/Feed";
import { CATEGORY_FALLBACK_PHOTO } from "@/components/listing/format";
import type { Category, SearchItem, SearchPage } from "@/components/listing/types";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata(): Promise<Metadata> {
  const { s } = await listingStrings();
  return { title: s.feedTitle };
}

const CATEGORIES: Category[] = ["land", "machinery", "market", "service"];

function parseCategory(v: unknown): Category | null {
  return typeof v === "string" && (CATEGORIES as string[]).includes(v) ? (v as Category) : null;
}

async function Discover({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const category = parseCategory(sp.category);
  const [{ s, lang }, session, { promotions }] = await Promise.all([listingStrings(), getSession(), getClientConfig()]);
  const qs = new URLSearchParams({ limit: "20", page: "1" });
  if (category) qs.set("category", category);
  const data = await serverApi<SearchPage>(`/search/listings?${qs}`, { auth: false }).catch(() => null);
  const vip = (data?.items ?? []).filter((x) => x.isVip).slice(0, 4);

  const chips: { value: Category | null; label: string }[] = [
    { value: null, label: s.all },
    { value: "land", label: s.land },
    { value: "machinery", label: s.machinery },
    { value: "market", label: s.market },
    { value: "service", label: s.service },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)_280px]">
      <h1 className="sr-only">{s.feedTitle}</h1>

      <nav aria-label={s.feedCategories} className="lg:sticky lg:top-[160px] lg:self-start">
        <p className="mb-3 hidden text-sm font-bold uppercase tracking-wide text-muted lg:block">{s.feedCategories}</p>
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
          {chips.map((c) => {
            const active = c.value === category;
            return (
              <li key={c.label} className="shrink-0">
                <Link
                  href={c.value ? `/kesf?category=${c.value}` : "/kesf"}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold transition lg:h-12 lg:rounded-2xl ${active ? "border-field bg-field-soft text-field-dark" : "border-line-strong bg-white text-ink hover:bg-ground"}`}
                >
                  {c.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section aria-label={s.feedTitle} className="min-w-0">
        {data ? (
          <Feed key={category ?? "all"} initialItems={data.items} total={data.total} category={category} signedIn={session !== null} s={s} lang={lang} />
        ) : (
          <p role="alert" className="rounded-3xl border border-line bg-white p-8 text-center text-lg text-muted">{s.loadError}</p>
        )}
      </section>

      <aside className="flex flex-col gap-4 lg:col-span-2 xl:col-span-1 xl:sticky xl:top-[160px] xl:self-start">
        {promotions && (
          <section aria-labelledby="vip-title" className="rounded-3xl border border-line bg-white p-4">
            <h2 id="vip-title" className="mb-3 text-lg font-extrabold">{s.vipListings}</h2>
            {vip.length === 0 ? (
              <p className="text-[15px] text-muted">{s.noVip}</p>
            ) : (
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
                {vip.map((item) => <VipRow key={item.id} item={item} negotiable={s.negotiable} lang={lang} />)}
              </ul>
            )}
          </section>
        )}
        <section className="rounded-3xl bg-field p-5 text-white">
          <h2 className="text-xl font-extrabold">{s.sellCtaTitle}</h2>
          <p className="mt-1 text-[15px] text-white/85">{s.sellCtaText}</p>
          <Link href="/elan-yerlesdir" className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-2xl bg-wheat px-5 font-bold text-ink hover:brightness-95">
            {s.postListing}
          </Link>
        </section>
      </aside>
    </div>
  );
}

function VipRow({ item, negotiable, lang }: { item: SearchItem; negotiable: string; lang: "az" | "ru" }) {
  const { main, perUnit } = priceLabels(item, lang);
  return (
    <li>
      <Link href={`/elan/${item.id}`} className="flex items-center gap-3 rounded-2xl p-2 hover:bg-ground">
        <img src={item.photoUrl || CATEGORY_FALLBACK_PHOTO[item.category]} alt="" loading="lazy" className="size-16 shrink-0 rounded-xl object-cover" />
        <span className="flex min-w-0 flex-col">
          <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{item.title}</span>
          <span className="font-extrabold">{main ?? negotiable}</span>
          {perUnit && <span className="text-[13px] font-bold text-field">{perUnit}</span>}
        </span>
      </Link>
    </li>
  );
}

function DiscoverSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)_280px]" aria-busy="true">
      <div className="h-12 animate-pulse rounded-2xl bg-line lg:h-64" />
      <div className="mx-auto h-[max(520px,32.5rem,calc(100dvh_-_249px))] w-full max-w-[480px] animate-pulse rounded-[28px] bg-line sm:h-[clamp(max(480px,30rem),calc(100dvh_-_249px),920px)] lg:h-[clamp(max(480px,30rem),calc(100dvh_-_177px),920px)]" />
      <div className="hidden h-80 animate-pulse rounded-3xl bg-line xl:block" />
    </div>
  );
}

export default function DiscoverPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DiscoverSkeleton />}>
      <Discover searchParams={searchParams} />
    </Suspense>
  );
}
