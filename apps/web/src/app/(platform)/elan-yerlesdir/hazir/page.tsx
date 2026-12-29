import { Suspense } from "react";
import { ListingCard, type ListingCardData } from "@/components/ListingCard";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { getLang } from "@/i18n";
import { post, type PostStrings } from "@/i18n/post";
import { serverApi } from "@/lib/server/api";
import { getClientConfig } from "@/lib/server/config";
import { requireSession } from "@/lib/server/session";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface FullListing {
  listing: Omit<ListingCardData, "photoUrl" | "quantity"> & { quantity: string | null; status: string };
  photos: { id: string; urls: Record<string, string> }[];
}

async function Done({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const id = typeof sp.id === "string" && UUID.test(sp.id) ? sp.id : null;
  const photosFailed = sp.photos === "failed";
  await requireSession(id ? `/elan-yerlesdir/hazir?id=${id}` : "/elan-yerlesdir");
  const lang = await getLang();
  const s: PostStrings = post[lang];

  const [full, { promotions }] = await Promise.all([
    id ? serverApi<FullListing>(`/listings/${id}/full`).catch(() => null) : null,
    getClientConfig(),
  ]);

  if (!id || !full) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-start gap-4 rounded-[var(--radius-card)] border border-line bg-white p-6">
        <p className="text-[17px] text-ink-2">{s.notFoundDone}</p>
        <ButtonLink href="/kabinet">{s.myListings}</ButtonLink>
      </div>
    );
  }

  const l = full.listing;
  const card: ListingCardData = {
    id: l.id,
    category: l.category,
    dealType: l.dealType,
    title: l.title,
    priceTotalQ: l.priceTotalQ,
    priceUnitQ: l.priceUnitQ,
    unit: l.unit,
    quantity: l.quantity,
    village: l.village,
    isVip: l.isVip,
    photoUrl: full.photos[0]?.urls["400"] ?? null,
  };

  // Listings are published at once (post-moderation). A listing the automatic checks held back
  // is still "pending": it gets the calmer wording and no promote button (the API refuses it).
  const live = l.status === "active";
  const boundaryFailed = sp.boundary === "failed";

  return (
    <div className="mx-auto grid max-w-[960px] gap-8 py-2 md:grid-cols-[minmax(0,1fr)_300px] md:items-start">
      <section className="flex flex-col gap-5">
        <span className="grid size-16 place-items-center rounded-full bg-field-soft text-field" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
        </span>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-[34px]">{live ? s.doneTitle : s.donePendingTitle}</h1>
        <p className="max-w-[56ch] text-[17px] leading-relaxed text-ink-2">{live ? s.doneText : s.donePendingText}</p>
        {photosFailed && <p role="status" className="rounded-2xl bg-[#fff1d6] p-4 text-[15px] font-semibold text-[#7a4e00]">{s.donePhotosFailed}</p>}
        {boundaryFailed && <p role="status" className="rounded-2xl bg-[#fff1d6] p-4 text-[15px] font-semibold text-[#7a4e00]">{s.boundaryFailedNote}</p>}

        {live ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <ButtonLink href={`/elan/${l.id}`} size="lg">{s.viewListing}</ButtonLink>
              {promotions && <ButtonLink href={`/kabinet/elan/${l.id}/one-cixar`} variant="wheat" size="lg">{s.promote}</ButtonLink>}
            </div>
            {promotions && <p className="text-base text-ink-2">{s.promoteText}</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5">
            <ButtonLink href="/kabinet" size="lg" className="self-start">{s.myListings}</ButtonLink>
            {promotions && (
              <p role="note" className="flex items-start gap-2 rounded-2xl bg-field-soft p-4 text-base text-ink-2">
                <svg className="mt-0.5 shrink-0 text-field" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>
                <span>{s.promoteLater}</span>
              </p>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/elan-yerlesdir" variant="secondary">{s.postAnother}</ButtonLink>
          {live && <ButtonLink href="/kabinet" variant="ghost">{s.myListings}</ButtonLink>}
        </div>
      </section>

      <aside className="flex flex-col gap-3">
        <Badge tone={live ? "active" : "pending"}>{live ? s.statusActive : s.statusPending}</Badge>
        <div inert>
          <ListingCard item={card} negotiable={s.negotiable} lang={lang} />
        </div>
      </aside>
    </div>
  );
}

export default function PostDonePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[960px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <Done searchParams={searchParams} />
    </Suspense>
  );
}
