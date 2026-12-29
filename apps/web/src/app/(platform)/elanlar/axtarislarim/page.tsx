import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { DeleteSavedSearchButton } from "@/components/browse/DeleteSavedSearchButton";
import { getDistricts, type SavedSearch } from "@/components/browse/data";
import { browseHref, filtersFromSaved } from "@/components/browse/params";
import { describeFilters } from "@/components/browse/summary";
import { redirect } from "next/navigation";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { requireSession } from "@/lib/server/session";
import { getLang, t } from "@/i18n";
import { browse, fill } from "@/i18n/browse";
import { common } from "@/i18n/common";

export const metadata: Metadata = { title: browse.az.metaSavedTitle };

export default function SavedSearchesPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <Suspense fallback={<SavedSkeleton />}>
        <SavedList />
      </Suspense>
    </div>
  );
}

function SavedSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="mb-3 h-9 w-56 animate-pulse rounded-xl bg-line" />
      {Array.from({ length: 3 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-[var(--radius-card)] bg-line" />)}
    </div>
  );
}

async function SavedList() {
  await requireSession("/elanlar/axtarislarim");
  const [s, c, lang] = await Promise.all([t(browse), t(common), getLang()]);
  const [list, districts] = await Promise.all([
    serverApi<SavedSearch[]>("/me/saved-searches").catch((e: unknown) => {
      // A token the API no longer accepts means the user must sign in again, not a load error.
      if (e instanceof ServerApiError && e.status === 401) redirect(`/giris?next=${encodeURIComponent("/elanlar/axtarislarim")}`);
      return null;
    }),
    getDistricts(lang),
  ]);
  const dateFmt = new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "az-AZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Baku" });

  return (
    <>
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">{s.savedTitle}</h1>
      <p className="mt-2 text-base text-ink-2">{s.savedIntro}</p>

      {list === null ? (
        <div role="alert" className="mt-6 flex flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-white p-6">
          <p className="text-base text-ink-2">{c.loadError}</p>
          <Link href="/elanlar/axtarislarim" className={buttonClass("secondary")}>{c.retry}</Link>
        </div>
      ) : list.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-line bg-white px-6 py-12 text-center">
          <h2 className="text-xl font-extrabold">{s.savedEmptyTitle}</h2>
          <p className="max-w-md text-base text-ink-2">{s.savedEmptyText}</p>
          <Link href="/elanlar" className={buttonClass("primary", "md", "mt-2")}>{s.goToListings}</Link>
        </div>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {list.map((item) => {
            const filters = filtersFromSaved(item.query);
            const district = districts.find((d) => d.id === filters.districtId)?.name;
            const created = new Date(item.createdAt);
            return (
              <li key={item.id} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-white p-4 sm:flex-row sm:items-center sm:p-5">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-extrabold leading-snug">{item.label}</h2>
                  <p className="mt-1 text-[15px] text-ink-2">{describeFilters(filters, s, district).join(" · ")}</p>
                  {!Number.isNaN(created.getTime()) && <p className="mt-1 text-[13px] text-muted">{fill(s.savedOn, { date: dateFmt.format(created) })}</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Link href={browseHref(filters, { page: 1 })} className={buttonClass("primary", "md", "flex-1 sm:flex-none")}>{s.open}</Link>
                  <DeleteSavedSearchButton id={item.id} s={s} label={item.label} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
