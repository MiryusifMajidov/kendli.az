import { Suspense } from "react";
import { ListingCard, type ListingCardData } from "@/components/ListingCard";
import { ButtonLink } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { getLang } from "@/i18n";
import { post, type PostStrings } from "@/i18n/post";
import { serverApi } from "@/lib/server/api";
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
  const s: PostStrings = post[await getLang()];

  const full = id ? await serverApi<FullListing>(`/listings/${id}/full`).catch(() => null) : null;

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

  return (
    <div className="mx-auto grid max-w-[960px] gap-8 py-2 md:grid-cols-[minmax(0,1fr)_300px] md:items-start">
      <section className="flex flex-col gap-5">
        <span className="grid size-16 place-items-center rounded-full bg-field-soft text-field" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
        </span>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-[34px]">{s.doneTitle}</h1>
        <p className="max-w-[56ch] text-[17px] leading-relaxed text-ink-2">{s.doneText}</p>
        {photosFailed && <p role="status" className="rounded-2xl bg-[#fff1d6] p-4 text-[15px] font-semibold text-[#7a4e00]">{s.donePhotosFailed}</p>}

        {l.status === "active" ? (
          <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-white p-5">
            <p className="text-lg font-extrabold">{s.promoteTitle}</p>
            <p className="text-base text-ink-2">{s.promoteText}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <ButtonLink href={`/kabinet/elan/${l.id}/one-cixar`} variant="wheat" size="lg">{s.promote}</ButtonLink>
              <ButtonLink href="/kabinet" variant="secondary" size="lg">{s.myListings}</ButtonLink>
            </div>
          </div>
        ) : (
          // A listing under review cannot be promoted yet (the API refuses it), so no promote link here.
          <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5">
            <ButtonLink href="/kabinet" size="lg" className="self-start">{s.myListings}</ButtonLink>
            <p role="note" className="flex items-start gap-2 rounded-2xl bg-field-soft p-4 text-base text-ink-2">
              <svg className="mt-0.5 shrink-0 text-field" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></svg>
              <span>{s.promoteLater}</span>
            </p>
          </div>
        )}
        <ButtonLink href="/elan-yerlesdir" variant="ghost" className="self-start">{s.postAnother}</ButtonLink>
      </section>

      <aside className="flex flex-col gap-3">
        <Badge tone="pending">{s.statusPending}</Badge>
        <div inert>
          <ListingCard item={card} negotiable="—" />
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
