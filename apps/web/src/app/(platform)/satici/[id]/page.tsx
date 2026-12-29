import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/lib/server/session";
import { serverApi } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { common } from "@/i18n/common";
import { account, accountErrors, fill } from "@/i18n/account";
import { VerifiedMark } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { ListingCard, type ListingCardData } from "@/components/ListingCard";
import { ReportSeller } from "@/components/account/ReportSeller";
import { notFoundOn } from "@/components/account/data";
import type { Page } from "@/components/account/types";

type SearchParams = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: { params: Props["params"] }): Promise<Metadata> {
  const { id } = await params;
  // Later pages (?cursor=) belong to the same address.
  const alternates = { canonical: `/satici/${encodeURIComponent(id)}` };
  // Same call as the page's own, so both share one request.
  const seller = await serverApi<SellerDto>(`/users/${encodeURIComponent(id)}`, { auth: false }).catch(() => null);
  if (!seller?.name) return { title: "Satıcı · Продавец", alternates };
  const s = await t(account);
  return { title: seller.name, description: `${seller.name} · ${fill(s.sellerActive, { n: seller.activeListings })}`, alternates };
}

interface SellerDto {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  verifiedLevel: number;
  memberSince: string;
  activeListings: number;
}

async function Seller({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const cursor = typeof sp.cursor === "string" && sp.cursor.length <= 200 ? sp.cursor : undefined;
  const [s, errors, c, lang, session, seller, page] = await Promise.all([
    t(account),
    t(accountErrors),
    t(common),
    getLang(),
    getSession(),
    serverApi<SellerDto>(`/users/${encodeURIComponent(id)}`, { auth: false }).catch(notFoundOn),
    serverApi<Page<ListingCardData>>(`/users/${encodeURIComponent(id)}/listings?limit=24${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { auth: false }).catch(notFoundOn),
  ]);
  const since = new Date(seller.memberSince).toLocaleDateString(lang === "ru" ? "ru-RU" : "az-AZ", { year: "numeric", month: "long" });
  const name = seller.name ?? s.sellerNoName;
  const isSelf = session?.userId === seller.id;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="flex h-fit flex-col items-center gap-2 rounded-[var(--radius-card)] border border-line bg-white p-6 text-center lg:sticky lg:top-[150px]">
        <div className="size-24 overflow-hidden rounded-full bg-[#dce8dc]">
          {seller.avatarUrl ? (
            <img src={seller.avatarUrl} alt="" className="size-full object-cover" />
          ) : (
            <span aria-hidden="true" className="grid size-full place-items-center text-3xl font-extrabold text-ink-2">{name.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <h1 className="flex items-center gap-1.5 text-2xl font-extrabold">
          {name}
          {seller.verifiedLevel >= 2 && <VerifiedMark label={s.sellerVerified} />}
        </h1>
        {seller.verifiedLevel >= 2 && <p className="text-base font-bold text-verify">{s.sellerVerified}</p>}
        <p className="text-base text-ink-2">{s.memberSince} {since}</p>
        <p className="text-base font-semibold">{fill(s.sellerActive, { n: seller.activeListings })}</p>
        {!isSelf && (
          <div className="mt-2 border-t border-line pt-3">
            {session ? (
              <ReportSeller sellerId={seller.id} s={s} cancel={c.cancel} errors={errors} />
            ) : (
              <Link href={`/giris?next=${encodeURIComponent(`/satici/${seller.id}`)}`} className="inline-flex min-h-11 items-center text-base font-semibold text-muted underline underline-offset-4 hover:text-ink">
                {s.reportLoginNeeded}
              </Link>
            )}
          </div>
        )}
      </aside>

      <section aria-labelledby="seller-listings" className="flex min-w-0 flex-col gap-4">
        <h2 id="seller-listings" className="text-2xl font-extrabold">{s.sellerListings}</h2>
        {page.items.length === 0 ? (
          <p className="rounded-[var(--radius-card)] border border-line bg-white px-5 py-12 text-center text-lg text-ink-2">{s.sellerNoListings}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3">
            {page.items.map((item) => (
              <li key={item.id}>
                <ListingCard item={item} viewsLabel={c.views} negotiable={c.negotiable} lang={lang} />
              </li>
            ))}
          </ul>
        )}
        {page.nextCursor && (
          <ButtonLink href={`/satici/${seller.id}?cursor=${encodeURIComponent(page.nextCursor)}`} variant="secondary" className="self-center">{s.loadMore}</ButtonLink>
        )}
      </section>
    </div>
  );
}

export default function SellerPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div className="h-[600px] animate-pulse rounded-[var(--radius-card)] bg-line" />}>
      <Seller params={params} searchParams={searchParams} />
    </Suspense>
  );
}
