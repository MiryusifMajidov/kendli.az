import { Suspense } from "react";
import type { Metadata } from "next";
import { MapBrowser } from "@/components/browse/MapBrowser";
import { browseHref, filterApiParams, parseFilters, type RawParams } from "@/components/browse/params";
import { getLang, t } from "@/i18n";
import { browse } from "@/i18n/browse";
import { common } from "@/i18n/common";

export const metadata: Metadata = { title: browse.az.metaMapTitle };

/** Header (72px) + section tabs (56px) are sticky above; the map takes the rest of the screen. */
const FULL_HEIGHT = "-my-6 h-[calc(100dvh-128px)] py-3 sm:py-4";

export default function MapPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  return (
    <div className={FULL_HEIGHT}>
      <Suspense fallback={<div className="size-full animate-pulse rounded-[var(--radius-card)] bg-line" />}>
        <MapInner searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MapInner({ searchParams }: { searchParams: Promise<RawParams> }) {
  const [sp, s, c, lang] = await Promise.all([searchParams, t(browse), t(common), getLang()]);
  const filters = parseFilters(sp);
  return (
    <>
      <h1 className="sr-only">{s.metaMapTitle}</h1>
      <MapBrowser s={s} lang={lang} filterQuery={filterApiParams(filters).toString()} listHref={browseHref(filters, { page: 1 })} negotiable={c.negotiable} />
    </>
  );
}
