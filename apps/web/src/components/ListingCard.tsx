import Link from "next/link";
import { priceLabels } from "@kendli/shared";
import { Badge } from "@/components/ui/Badge";

export interface ListingCardData {
  id: string;
  category: "land" | "machinery" | "market" | "service";
  dealType?: "sale" | "rent";
  title: string;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  unit: string | null;
  quantity: string | number | null;
  village?: string | null;
  viewsCount?: number;
  isVip?: boolean;
  /** 400px WebP of the first photo, when the listing has photos. */
  photoUrl?: string | null;
}

type Lang = "az" | "ru";

const FALLBACK: Record<ListingCardData["category"], string> = {
  land: "/images/rows.webp",
  machinery: "/images/tractor.webp",
  market: "/images/carrots.webp",
  service: "/images/greenhouse.webp",
};

const TEXT: Record<Lang, { rent: string; views: string; negotiable: string; locale: string }> = {
  az: { rent: "İcarə", views: "baxış", negotiable: "Razılaşma ilə", locale: "az-AZ" },
  ru: { rent: "Аренда", views: "просм.", negotiable: "Договорная", locale: "ru-RU" },
};

/** Unit price only in the seller's chosen unit; hidden for single items and for 'ədəd'. */
export function unitPriceLabel(item: Pick<ListingCardData, "priceUnitQ" | "unit" | "quantity">, lang: Lang = "az") {
  return priceLabels({ priceTotalQ: 0, priceUnitQ: item.priceUnitQ, unit: item.unit, quantity: item.quantity }, lang).perUnit;
}

export function ListingCard({ item, viewsLabel, negotiable, lang = "az" }: { item: ListingCardData; viewsLabel?: string; negotiable?: string; lang?: Lang }) {
  const t = TEXT[lang];
  const { main, perUnit } = priceLabels(item, lang);
  return (
    <Link href={`/elan/${item.id}`} className="group block overflow-hidden rounded-[var(--radius-card)] border border-line bg-white transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative aspect-[4/3] overflow-hidden bg-line">
        <img src={item.photoUrl || FALLBACK[item.category]} alt="" loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        <span className="absolute left-2.5 top-2.5 flex gap-1.5">
          {item.isVip && <Badge tone="vip">VIP</Badge>}
          {item.dealType === "rent" && <Badge tone="rent">{t.rent}</Badge>}
        </span>
      </div>
      <div className="flex flex-col gap-0.5 px-3.5 pb-3.5 pt-3">
        <span className="text-[19px] font-extrabold">{main ?? negotiable ?? t.negotiable}</span>
        {perUnit && <span className="text-[13px] font-bold text-field">{perUnit}</span>}
        <span className="line-clamp-2 min-h-[2.6em] text-[15px] font-semibold leading-[1.3]">{item.title}</span>
        <span className="flex text-[13px] text-muted">
          <span className="truncate">{item.village ?? ""}</span>
          {item.viewsCount != null && <span className="ml-auto shrink-0">{item.viewsCount.toLocaleString(t.locale)} {viewsLabel ?? t.views}</span>}
        </span>
      </div>
    </Link>
  );
}
