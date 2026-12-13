import { Suspense } from "react";
import type { Metadata } from "next";
import { api, type Category, type ListingCardDto } from "@/lib/api";
import { ListingCard } from "@/components/ListingCard";

export const metadata: Metadata = { title: "Elanlar" };

const TITLES: Record<Category | "all", string> = {
  all: "Bütün elanlar",
  land: "Torpaq sahələri",
  machinery: "Texnika",
  market: "Bazar",
  service: "Xidmətlər",
};
const CATEGORIES = new Set<Category>(["land", "machinery", "market", "service"]);

async function Results({ category }: { category?: Category }) {
  const qs = new URLSearchParams({ limit: "24", ...(category ? { category } : {}) });
  const data = await api<{ items: ListingCardDto[]; nextCursor: string | null }>(`/listings?${qs}`).catch(() => null);
  if (!data) return <p className="rounded-2xl bg-white p-6 text-muted">Elanları yükləmək olmadı. Bir az sonra yenidən yoxlayın.</p>;
  if (data.items.length === 0) return <p className="rounded-2xl bg-white p-6 text-muted">Bu bölmədə hələ elan yoxdur.</p>;
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
      {data.items.map((item) => <ListingCard key={item.id} item={item} />)}
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4" aria-label="Yüklənir">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-[var(--radius-card)] bg-line" />)}
    </div>
  );
}

async function Heading({ searchParams }: { searchParams: PageProps<"/elanlar">["searchParams"] }) {
  const sp = await searchParams;
  const category = typeof sp.category === "string" && CATEGORIES.has(sp.category as Category) ? (sp.category as Category) : undefined;
  return (
    <>
      <h1 className="mb-5 text-3xl font-extrabold tracking-tight">{TITLES[category ?? "all"]}</h1>
      <Suspense fallback={<ResultsSkeleton />}>
        <Results category={category} />
      </Suspense>
    </>
  );
}

export default function ListingsPage({ searchParams }: PageProps<"/elanlar">) {
  return (
    <Suspense fallback={<ResultsSkeleton />}>
      <Heading searchParams={searchParams} />
    </Suspense>
  );
}
