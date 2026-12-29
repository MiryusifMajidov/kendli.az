import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { priceLabels } from "@sifte/shared";
import { isSessionOver, serverApi, ServerApiError } from "@/lib/server/api";
import { getSession } from "@/lib/server/session";
import { ListingCard } from "@/components/ListingCard";
import { Map } from "@/components/map";
import { centroidOf, fromLngLat, plotAreaText } from "@/components/map/geometry";
import { Badge, VerifiedMark } from "@/components/ui/Badge";
import { fmt } from "@/i18n/listing";
import { listingStrings } from "@/components/listing/strings";
import { CATEGORY_FALLBACK_PHOTO, countText, quantityText, UUID_RE } from "@/components/listing/format";
import { Gallery } from "@/components/listing/Gallery";
import { Specs, specRows } from "@/components/listing/Specs";
import { TranslatableText } from "@/components/listing/TranslatableText";
import { Comments } from "@/components/listing/Comments";
import { ContactActions, ViewTracker } from "@/components/listing/ContactActions";
import { ReactionButtons } from "@/components/listing/Reactions";
import { ReportDialog } from "@/components/listing/ReportDialog";
import { CalendarIcon, EyeIcon, PinIcon, ShieldIcon } from "@/components/listing/Icons";
import type { CommentPage, District, Engagement, ListingFull, SearchPage } from "@/components/listing/types";

type Params = PageProps<"/elan/[id]">["params"];

/** A listing that could not be loaded: an empty error page must not replace the real one in search results. */
const NO_LISTING_METADATA: Metadata = { title: { absolute: "siftə.az" }, robots: { index: false } };

/** Public data only (no viewer token), so the metadata is the same for every visitor and crawler. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  if (!UUID_RE.test(id)) return NO_LISTING_METADATA;
  const data = await serverApi<ListingFull>(`/listings/${id}/full`, { auth: false }).catch(() => null);
  if (!data) return NO_LISTING_METADATA;
  const l = data.listing;
  const price = priceLabels(l).main;
  const description = [price, l.village, l.description.replace(/\s+/g, " ").slice(0, 150)].filter(Boolean).join(" · ");
  const image = data.photos[0]?.urls[960];
  // The page's openGraph replaces the root one, so the site name and the brand card are repeated here.
  return {
    title: l.title,
    description,
    alternates: { canonical: `/elan/${id}` },
    openGraph: {
      title: l.title,
      description,
      type: "website",
      siteName: "siftə.az",
      locale: "az_AZ",
      alternateLocale: ["ru_RU"],
      images: image ? [{ url: image, width: 960 }] : [{ url: "/opengraph-image", width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title: l.title, description, images: [image ?? "/opengraph-image"] },
  };
}

async function Detail({ params }: { params: Params }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [{ s, lang }, session] = await Promise.all([listingStrings(), getSession()]);

  const data = await serverApi<ListingFull>(`/listings/${id}/full`).catch((e: unknown) => {
    if (e instanceof ServerApiError && (e.status === 404 || e.status === 400)) notFound();
    if (isSessionOver(e)) redirect("/session/end");
    return null;
  });
  if (!data) {
    // API down or a 5xx: a calm message with a way back instead of a crashed page.
    return (
      <div role="alert" className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-3xl border border-line bg-white p-8 text-center">
        <p className="text-lg text-ink-2">{s.loadError}</p>
        <Link href={`/elan/${id}`} className="inline-flex h-12 items-center rounded-2xl bg-field px-5 font-bold text-white hover:bg-field-dark">{s.retry}</Link>
        <Link href="/elanlar" className="inline-flex min-h-11 items-center font-bold text-field hover:underline">{s.allListings}</Link>
      </div>
    );
  }
  const l = data.listing;
  const isPublic = l.status === "active" || l.status === "sold";

  const emptyComments: CommentPage = { items: [], nextCursor: null };
  const [engagement, comments, districts, similar] = await Promise.all([
    serverApi<Engagement>(`/listings/${id}/engagement`).catch(() => null),
    isPublic ? serverApi<CommentPage>(`/listings/${id}/comments?limit=20`, { auth: false }).catch(() => emptyComments) : emptyComments,
    l.districtId ? serverApi<District[]>(`/geo/districts?lang=${lang}`, { auth: false }).catch(() => [] as District[]) : ([] as District[]),
    serverApi<SearchPage>(`/search/listings?category=${l.category}&limit=9`, { auth: false }).catch(() => null),
  ]);

  const district = districts.find((d) => d.id === l.districtId)?.name ?? null;
  const place = [l.village, district].filter(Boolean).join(", ");
  const { main, perUnit } = priceLabels(l, lang);
  const qty = quantityText(s, l.quantity, l.unit, lang);
  const posted = new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "az-AZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Baku" }).format(new Date(l.createdAt));
  const memberYear = new Date(data.seller.memberSince).getUTCFullYear();
  const verified = data.seller.verifiedLevel >= 2;
  const sellerName = data.seller.name || s.seller;
  const translateTarget: "az" | "ru" = l.lang === lang ? (lang === "az" ? "ru" : "az") : lang;
  const similarItems = (similar?.items ?? []).filter((x) => x.id !== l.id).slice(0, 8);
  const categoryLabel = { land: s.land, machinery: s.machinery, market: s.market, service: s.service }[l.category];
  const statusLabel = { pending: s.statusPending, rejected: s.statusRejected, sold: s.statusSold, archived: s.statusArchived, active: null }[l.status];
  const nf = (n: number) => countText(n, lang);
  // Land plots the seller outlined on the map: [lng, lat] open ring plus its true area from PostGIS.
  const plot = l.category === "land" ? fromLngLat(data.details?.boundary) : null;
  const plotSot = typeof data.details?.boundaryAreaSot === "number" ? data.details.boundaryAreaSot : null;
  const mapCenter = data.location ?? (plot ? centroidOf(plot) : null);

  const chips = (
    <>
      {l.isVip && <Badge tone="vip">{s.vip}</Badge>}
      <Badge tone={l.dealType === "rent" ? "rent" : "sale"}>{l.dealType === "rent" ? s.rent : s.sale}</Badge>
      {statusLabel && <Badge tone={l.status === "sold" ? "muted" : l.status === "rejected" ? "rejected" : "pending"}>{statusLabel}</Badge>}
    </>
  );

  return (
    <div className="flex flex-col gap-10">
      {isPublic && !data.isOwner && <ViewTracker listingId={l.id} />}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:gap-8">
        {/* Gallery and title */}
        <div className="flex min-w-0 flex-col gap-5">
          <nav aria-label={s.breadcrumb} className="text-[15px] text-muted">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li><Link href="/elanlar" className="hover:text-field hover:underline">{s.allListings}</Link></li>
              <li aria-hidden="true">›</li>
              <li><Link href={`/elanlar?category=${l.category}`} className="hover:text-field hover:underline">{categoryLabel}</Link></li>
            </ol>
          </nav>
          <Gallery key={l.id} photos={data.photos} fallback={CATEGORY_FALLBACK_PHOTO[l.category]} title={l.title} badges={chips} s={s} />
          <header className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              <span className="inline-flex h-8 items-center rounded-full bg-field-soft px-3 text-sm font-bold text-field-dark">{categoryLabel}</span>
              {data.type && <span className="inline-flex h-8 items-center rounded-full bg-[#e8ede5] px-3 text-sm font-semibold text-ink-2">{data.otherText || (lang === "ru" ? data.type.nameRu : data.type.nameAz)}</span>}
              {qty && <span className="inline-flex h-8 items-center rounded-full bg-[#e8ede5] px-3 text-sm font-semibold text-ink-2">{qty}</span>}
            </div>
            <h1 className="break-words text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">{l.title}</h1>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-base text-ink-2">
              {place && <li className="inline-flex items-center gap-1.5"><PinIcon size={18} className="text-muted" />{place}</li>}
              <li className="inline-flex items-center gap-1.5"><CalendarIcon size={18} className="text-muted" /><span>{s.posted}: <time dateTime={l.createdAt}>{posted}</time></span></li>
              <li className="inline-flex items-center gap-1.5"><EyeIcon size={18} className="text-muted" />{fmt(s.publicViews, { n: nf(l.viewsCount) })}</li>
            </ul>
            {data.isOwner && !isPublic && <p className="rounded-2xl bg-[#fff1d6] p-4 font-semibold text-[#7a4e00]">{s.notVisibleNote}</p>}
          </header>
        </div>

        {/* Sticky contact card */}
        <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex flex-col gap-4 lg:sticky lg:top-[144px]">
            <div className="flex flex-col gap-4 rounded-3xl border border-line bg-white p-5 sm:p-6">
              <div>
                <p className="text-4xl font-extrabold tracking-tight">{main ?? s.negotiable}</p>
                {perUnit && <p className="mt-1 text-lg font-bold text-field">{perUnit}</p>}
              </div>
              {data.isOwner ? (
                <div className="flex flex-col gap-3">
                  <p className="font-semibold text-ink-2">{s.ownListing}</p>
                  <Link href="/kabinet" className="inline-flex h-14 items-center justify-center rounded-2xl bg-field px-5 text-lg font-bold text-white hover:bg-field-dark">{s.manageListing}</Link>
                </div>
              ) : isPublic ? (
                <>
                  <ContactActions listingId={l.id} hasPhone={data.seller.hasPhone} s={s} />
                  <p className="text-[13px] text-muted">{data.seller.hasPhone ? s.contactHint : s.contactHintChat}</p>
                </>
              ) : null}
              {isPublic && (
                <ReactionButtons
                  listingId={l.id}
                  likes={engagement?.likes ?? 0}
                  liked={engagement?.likedByMe ?? false}
                  saved={engagement?.savedByMe ?? false}
                  signedIn={session !== null}
                  s={s}
                />
              )}
            </div>

            <Link href={`/satici/${data.seller.id}`} className="group flex items-center gap-3 rounded-3xl border border-line bg-white p-4 hover:border-field">
              <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-[#dce8dc] text-xl font-extrabold text-ink-2">
                {data.seller.avatarUrl ? <img src={data.seller.avatarUrl} alt="" className="size-full object-cover" /> : sellerName.charAt(0).toUpperCase()}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="flex items-center gap-1.5 text-lg font-bold">
                  <span className="truncate">{sellerName}</span>
                  {verified && <VerifiedMark label={s.verifiedSeller} />}
                </span>
                <span className="text-sm text-muted">{fmt(s.memberSince, { year: memberYear })}</span>
                <span className="text-sm font-bold text-field group-hover:underline">{s.sellerProfile}</span>
              </span>
            </Link>

            <div className="flex gap-3 rounded-3xl bg-field-soft p-4 text-field-dark">
              <ShieldIcon size={24} className="shrink-0" />
              <div>
                <p className="font-bold">{s.safetyTitle}</p>
                <p className="text-[15px] leading-relaxed">{s.safetyText}</p>
              </div>
            </div>

            {isPublic && !data.isOwner && (
              <div className="px-1">
                <ReportDialog listingId={l.id} signedIn={session !== null} s={s} />
              </div>
            )}
          </div>
        </aside>

        {/* Facts, description, map, comments */}
        <div className="flex min-w-0 flex-col gap-6 lg:col-start-1">
          <Specs rows={specRows(data, s, lang, district)} title={s.details} />
          <section aria-labelledby="desc-title" className="rounded-3xl border border-line bg-white p-5 sm:p-6">
            <h2 id="desc-title" className="mb-4 text-2xl font-extrabold tracking-tight">{s.description}</h2>
            <TranslatableText listingId={l.id} text={l.description} target={translateTarget} emptyText={s.noDescription} s={s} />
          </section>
          {mapCenter && (
            <section aria-labelledby="map-title" className="rounded-3xl border border-line bg-white p-5 sm:p-6">
              <h2 id="map-title" className="mb-4 text-2xl font-extrabold tracking-tight">{s.location}</h2>
              {place && <p className="mb-3 text-ink-2">{place}</p>}
              {plot && plotSot != null && plotSot > 0 && (
                <p className="mb-3 inline-flex items-center gap-2 rounded-2xl bg-field-soft px-4 py-2 text-base font-bold text-field-dark">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M4 7l7-4 9 5-3 12-11-2z" /></svg>
                  {fmt(s.plotDrawnArea, { area: plotAreaText(plotSot, lang, { sot: s.unit_sot, ha: s.unit_ha }) })}
                </p>
              )}
              <div className="h-72 sm:h-96">
                <Map
                  center={mapCenter}
                  zoom={plot ? 16 : 13}
                  markers={data.location ? [{ id: l.id, lat: data.location.lat, lng: data.location.lng }] : []}
                  polygon={plot}
                  fitPolygon
                  ariaLabel={plot ? s.plotMapLabel : s.mapLabel}
                  className="size-full"
                />
              </div>
            </section>
          )}
          {isPublic && (
            <Comments
              listingId={l.id}
              initial={comments}
              total={engagement?.comments ?? comments.items.length}
              viewerId={session?.userId ?? null}
              isOwner={data.isOwner}
              canComment={l.status === "active"}
              s={s}
              lang={lang}
            />
          )}
        </div>
      </div>

      {similarItems.length > 0 && (
        <section aria-labelledby="similar-title">
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 id="similar-title" className="text-2xl font-extrabold tracking-tight">{s.similar}</h2>
            <Link href={`/elanlar?category=${l.category}`} className="inline-flex min-h-11 items-center font-bold text-field hover:underline">{categoryLabel} →</Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {similarItems.map((item) => <ListingCard key={item.id} item={item} viewsLabel={s.views} negotiable={s.negotiable} lang={lang} />)}
          </div>
        </section>
      )}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]" aria-busy="true">
      <div className="flex flex-col gap-4">
        <div className="aspect-[16/10] animate-pulse rounded-3xl bg-line" />
        <div className="h-10 w-3/4 animate-pulse rounded-xl bg-line" />
        <div className="h-6 w-1/2 animate-pulse rounded-xl bg-line" />
      </div>
      <div className="h-96 animate-pulse rounded-3xl bg-line" />
    </div>
  );
}

export default function ListingPage({ params }: PageProps<"/elan/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}
