import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getClientConfig } from "@/lib/server/config";
import { requireSession } from "@/lib/server/session";
import { serverApi } from "@/lib/server/api";
import { t } from "@/i18n";
import { account, accountErrors } from "@/i18n/account";
import { PromoteForm } from "@/components/account/PromoteForm";
import { notFoundOn } from "@/components/account/data";
import type { ListingFullDto } from "@/components/account/types";

export const metadata: Metadata = { title: "İrəli çək · Поднять", robots: { index: false } };

type Props = { params: Promise<{ id: string }> };

type PromoType = "bump" | "vip7" | "vip30";

async function Promote({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireSession(`/kabinet/elan/${id}/one-cixar`);
  // The free version sells nothing: an old link leads to the listing's own page.
  if (!(await getClientConfig()).promotions) redirect(`/kabinet/elan/${encodeURIComponent(id)}`);
  const [s, errors, full, prices] = await Promise.all([
    t(account),
    t(accountErrors),
    serverApi<ListingFullDto>(`/listings/${encodeURIComponent(id)}/full`).catch(notFoundOn),
    serverApi<{ type: PromoType; amountQ: number; days: number }[]>("/promotions/prices", { auth: false }),
  ]);
  if (!full.isOwner) notFound();
  const l = full.listing;

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-6">
      <Link href="/kabinet" className="inline-flex min-h-11 w-fit items-center gap-2 text-base font-bold text-field hover:underline">← {s.backToDashboard}</Link>
      <div>
        <h1 className="text-[28px] font-extrabold tracking-tight">{s.promoteTitle}</h1>
        <p className="mt-1 text-lg text-ink-2">{s.promoteLead}</p>
        <p className="mt-3 rounded-2xl bg-white px-4 py-3 text-base font-bold ring-1 ring-line">{l.title}</p>
      </div>
      <div className="rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-6">
        {l.status === "active" ? (
          <PromoteForm listingId={l.id} prices={prices} s={s} errors={errors} />
        ) : (
          <p className="text-base font-semibold text-ink-2">{s.promoteNotActive}</p>
        )}
      </div>
    </div>
  );
}

export default function PromotePage({ params }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto h-[500px] max-w-[640px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <Promote params={params} />
    </Suspense>
  );
}
