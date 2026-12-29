import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/server/session";
import { serverApi } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { account, accountErrors } from "@/i18n/account";
import { common } from "@/i18n/common";
import { post } from "@/i18n/post";
import { EditListingForm } from "@/components/account/EditListingForm";
import { EditPhotos } from "@/components/account/EditPhotos";
import { StatusBadge } from "@/components/account/StatusBadge";
import { notFoundOn } from "@/components/account/data";
import { unitLabel } from "@/components/account/units";
import type { ListingFullDto } from "@/components/account/types";

export const metadata: Metadata = { title: "Redaktə · Редактирование", robots: { index: false } };

type Props = { params: Promise<{ id: string }> };

async function Edit({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(`/kabinet/elan/${id}/redakte`);
  const [s, errors, c, lang, full] = await Promise.all([
    t(account),
    t(accountErrors),
    t(common),
    getLang(),
    serverApi<ListingFullDto>(`/listings/${encodeURIComponent(id)}/full`).catch(notFoundOn),
  ]);
  if (!full.isOwner) notFound();
  const l = full.listing;
  // Single items (ədəd, quantity 1) and listings without a unit are priced as one total.
  const unit = l.unit && l.unit !== "eded" && Number(l.quantity) !== 1 ? unitLabel(l.unit, lang) : null;

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-6">
      <Link href="/kabinet" className="inline-flex min-h-11 w-fit items-center gap-2 text-base font-bold text-field hover:underline">← {s.backToDashboard}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[28px] font-extrabold tracking-tight">{s.editTitle}</h1>
        <StatusBadge status={l.status} label={s[`status_${l.status}`]} />
      </div>
      <div className="rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-6">
        {l.status === "archived" ? (
          <p className="text-base font-semibold text-ink-2">{s.archivedLocked}</p>
        ) : (
          <EditListingForm
            listing={{
              id: l.id,
              category: l.category,
              title: l.title,
              description: l.description ?? "",
              dealType: l.dealType,
              status: l.status,
              priceTotalQ: l.priceTotalQ,
              priceUnitQ: l.priceUnitQ,
              quantity: l.quantity,
            }}
            unit={unit}
            s={s}
            errors={errors}
          />
        )}
      </div>
      {l.status !== "archived" && (
        <div className="rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-6">
          <EditPhotos listingId={l.id} initial={full.photos.map((p) => ({ id: p.id, url: p.urls["400"] }))} s={post[lang]} cancel={c.cancel} />
        </div>
      )}
    </div>
  );
}

export default function EditListingPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto h-[700px] max-w-[720px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <Edit params={params} />
    </Suspense>
  );
}
