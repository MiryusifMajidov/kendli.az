import { Suspense } from "react";
import { notFound } from "next/navigation";
import { formatAzn, UNIT_LABEL_AZ, type Unit } from "@kendli/shared";
import { api, ApiError } from "@/lib/api";

interface ListingDetailDto {
  listing: {
    id: string; title: string; description: string; priceTotalQ: number | null; priceUnitQ: number | null;
    unit: string | null; quantity: string | null; village: string | null; viewsCount: number; dealType: "sale" | "rent";
  };
  sellerName: string | null;
  sellerVerified: number;
}

async function Detail({ params }: { params: PageProps<"/elan/[id]">["params"] }) {
  const { id } = await params;
  const data = await api<ListingDetailDto>(`/listings/${id}`).catch((e) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  });
  const l = data.listing;
  const unit = l.unit ? UNIT_LABEL_AZ[l.unit as Unit] ?? l.unit : null;
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <article className="flex flex-col gap-4">
        <img src="/images/orchard.webp" alt="" className="aspect-[16/10] w-full rounded-3xl object-cover" />
        <h1 className="text-3xl font-extrabold tracking-tight">{l.title}</h1>
        <p className="text-muted">{[l.village, `${l.viewsCount} baxış`].filter(Boolean).join(" · ")}</p>
        {l.description && <p className="max-w-[72ch] whitespace-pre-line text-[17px] leading-relaxed">{l.description}</p>}
      </article>
      <aside className="h-fit rounded-3xl border border-line bg-white p-6 lg:sticky lg:top-[150px]">
        <p className="text-4xl font-extrabold tracking-tight">{l.priceTotalQ != null ? formatAzn(l.priceTotalQ) : "Razılaşma ilə"}</p>
        {l.priceUnitQ != null && unit && <p className="mt-1 font-bold text-field">{formatAzn(l.priceUnitQ)} / {unit}</p>}
        <p className="mt-4 text-ink-2">{data.sellerName ?? "Satıcı"}{data.sellerVerified >= 2 ? " · təsdiqlənib" : ""}</p>
      </aside>
    </div>
  );
}

export default function ListingPage({ params }: PageProps<"/elan/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-line" />}>
      <Detail params={params} />
    </Suspense>
  );
}
