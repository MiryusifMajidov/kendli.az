import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { formatAzn } from "@sifte/shared";
import { getClientConfig } from "@/lib/server/config";
import { requireSession } from "@/lib/server/session";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { t } from "@/i18n";
import { common } from "@/i18n/common";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { AccountSidebar } from "@/components/account/AccountSidebar";
import { ListingRowActions } from "@/components/account/ListingRowActions";
import { StatusBadge } from "@/components/account/StatusBadge";
import { loadAccount } from "@/components/account/data";
import { perUnitText } from "@/components/account/units";
import type { MyListingDto, Page } from "@/components/account/types";

export const metadata: Metadata = { title: "Kabinet · Кабинет", robots: { index: false } };

type SearchParams = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<SearchParams> };

const FALLBACK: Record<MyListingDto["category"], string> = {
  land: "/images/rows.webp",
  machinery: "/images/tractor.webp",
  market: "/images/carrots.webp",
  service: "/images/greenhouse.webp",
};

function vipActive(until: string | null): boolean {
  return until !== null && new Date(until).getTime() > Date.now();
}

function Tile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-5">
      <p className="text-base font-semibold text-muted">{label}</p>
      <p className="mt-1 text-[28px] font-extrabold tabular-nums tracking-tight">{typeof value === "number" ? value.toLocaleString("az-AZ") : value}</p>
    </div>
  );
}

async function Dashboard({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireSession("/kabinet");
  const sp = await searchParams;
  const cursor = typeof sp.cursor === "string" && sp.cursor.length <= 200 ? sp.cursor : undefined;
  // Pending and sold are counted over all listings (not just the page on screen); "50+" past one API page.
  const countStatus = (st: MyListingDto["status"]) =>
    serverApi<Page<MyListingDto>>(`/me/listings?status=${st}&limit=50`)
      .then((p): number | string => (p.nextCursor ? "50+" : p.items.length))
      .catch(() => "–");
  const [{ s, errors, lang, me, verification }, c, page, pendingCount, soldCount, { promotions }] = await Promise.all([
    loadAccount(),
    t(common),
    serverApi<Page<MyListingDto>>(`/me/listings?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`).catch((e: unknown) => {
      // A stale or edited ?cursor= link: start again from the first page.
      if (cursor && e instanceof ServerApiError && e.status === 400) redirect("/kabinet");
      throw e;
    }),
    countStatus("pending"),
    countStatus("sold"),
    getClientConfig(),
  ]);
  const items = page.items;
  const labels = {
    stats: s.actStats, edit: s.actEdit, promote: s.actPromote, sold: s.actSold, del: s.actDelete, actionsFor: s.actionsFor,
    soldTitle: s.soldConfirmTitle, soldText: s.soldConfirmText, soldYes: s.soldConfirmYes,
    deleteTitle: s.deleteConfirmTitle, deleteText: s.deleteConfirmText, deleteYes: s.deleteConfirmYes, cancel: c.cancel,
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
      <AccountSidebar me={me} verification={verification} active="listings" s={s} errors={errors} lang={lang} />

      <div className="flex min-w-0 flex-col gap-6">
        <h1 className="text-[28px] font-extrabold tracking-tight">{s.dashboardTitle}</h1>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Tile label={s.statActive} value={me.counts.activeListings} />
          <Tile label={s.statViews} value={me.counts.totalViews} />
          <Tile label={s.statPending} value={pendingCount} />
          <Tile label={s.statSold} value={soldCount} />
        </div>

        <section id="elanlarim" aria-labelledby="my-listings-title" className="rounded-[var(--radius-card)] border border-line bg-white">
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-4 sm:px-5">
            <h2 id="my-listings-title" className="text-xl font-extrabold">{s.myListings}</h2>
            <ButtonLink href="/elan-yerlesdir" variant="secondary" className="ml-auto">{c.postListing}</ButtonLink>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
              <p className="text-lg font-bold">{s.noListings}</p>
              <p className="text-base text-muted">{s.noListingsHint}</p>
            </div>
          ) : (
            <>
              <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_150px_80px_120px] gap-4 border-b border-line px-5 py-2.5 text-sm font-bold text-muted lg:grid">
                <span>{s.colListing}</span>
                <span>{s.colPrice}</span>
                <span>{s.colViews}</span>
                <span>{s.colStatus}</span>
              </div>
              <ul className="divide-y divide-line">
                {items.map((l) => {
                  const vip = vipActive(l.vipUntil);
                  const perUnit = perUnitText(l, lang);
                  return (
                    <li key={l.id} className="flex flex-col gap-3 px-4 py-4 sm:px-5">
                      <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_150px_80px_120px] lg:items-center lg:gap-4">
                        <div className="flex min-w-0 items-center gap-3 max-lg:contents">
                          <img src={l.photoUrl || FALLBACK[l.category]} alt="" className="aspect-[4/3] w-[72px] shrink-0 rounded-xl object-cover" />
                          <div className="min-w-0">
                            <Link href={`/elan/${l.id}`} className="line-clamp-2 text-base font-bold leading-snug hover:underline">{l.title}</Link>
                            {l.village && <p className="truncate text-sm text-muted">{l.village}</p>}
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 lg:hidden">
                              <span className="text-[17px] font-extrabold">{l.priceTotalQ != null ? formatAzn(l.priceTotalQ) : c.negotiable}</span>
                              {perUnit && <span className="text-sm font-bold text-field">{perUnit}</span>}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2 lg:hidden">
                              <StatusBadge status={l.status} label={s[`status_${l.status}`]} />
                              {vip && <Badge tone="vip">VIP</Badge>}
                              <span className="text-sm text-muted">{l.viewsCount.toLocaleString("az-AZ")} {c.views}</span>
                            </div>
                          </div>
                        </div>
                        <div className="hidden flex-col lg:flex">
                          <span className="text-[17px] font-extrabold">{l.priceTotalQ != null ? formatAzn(l.priceTotalQ) : c.negotiable}</span>
                          {perUnit && <span className="text-sm font-bold text-field">{perUnit}</span>}
                        </div>
                        <span className="hidden text-base tabular-nums lg:block">{l.viewsCount.toLocaleString("az-AZ")}</span>
                        <span className="hidden flex-wrap gap-1.5 lg:flex">
                          <StatusBadge status={l.status} label={s[`status_${l.status}`]} />
                          {vip && <Badge tone="vip">VIP</Badge>}
                        </span>
                      </div>
                      <ListingRowActions id={l.id} title={l.title} status={l.status} canPromote={promotions} labels={labels} errors={errors} />
                    </li>
                  );
                })}
              </ul>
              {(page.nextCursor || cursor) && (
                <div className="flex flex-wrap gap-3 border-t border-line px-5 py-4">
                  {cursor && <ButtonLink href="/kabinet#elanlarim" variant="secondary">{s.firstPage}</ButtonLink>}
                  {page.nextCursor && (
                    <ButtonLink href={`/kabinet?cursor=${encodeURIComponent(page.nextCursor)}#elanlarim`} variant="secondary">{s.nextPage}</ButtonLink>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default function KabinetPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<div className="h-[600px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}
