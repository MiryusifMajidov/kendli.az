import Link from "next/link";
import { formatAzn, UNIT_LABEL_AZ, type Unit } from "@kendli/shared";
import type { ListingCardDto } from "@/lib/api";

const FALLBACK: Record<ListingCardDto["category"], string> = {
  land: "/images/rows.webp",
  machinery: "/images/tractor.webp",
  market: "/images/carrots.webp",
  service: "/images/greenhouse.webp",
};

export function ListingCard({ item }: { item: ListingCardDto }) {
  const unit = item.unit ? UNIT_LABEL_AZ[item.unit as Unit] ?? item.unit : null;
  const showUnit = item.priceUnitQ != null && unit && unit !== "ədəd" && Number(item.quantity) !== 1;
  return (
    <Link
      href={`/elan/${item.id}`}
      className="group block overflow-hidden rounded-[var(--radius-card)] border border-line bg-white transition hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-line">
        {/* Real photos arrive with the media module; until then each category shows a stand-in. */}
        <img src={FALLBACK[item.category]} alt="" className="size-full object-cover transition duration-300 group-hover:scale-[1.03]" loading="lazy" />
        {item.isVip && (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-wheat px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-ink">VIP</span>
        )}
      </div>
      <div className="flex flex-col gap-0.5 px-3.5 pb-3.5 pt-3">
        <span className="text-[19px] font-extrabold">{item.priceTotalQ != null ? formatAzn(item.priceTotalQ) : "Razılaşma ilə"}</span>
        {showUnit && <span className="text-[13px] font-bold text-field">{formatAzn(item.priceUnitQ!)} / {unit}</span>}
        <span className="line-clamp-2 min-h-[2.6em] text-[15px] font-semibold leading-[1.3]">{item.title}</span>
        <span className="flex text-[13px] text-muted">
          <span>{item.village ?? ""}</span>
          <span className="ml-auto">{item.viewsCount.toLocaleString("az-AZ")} baxış</span>
        </span>
      </div>
    </Link>
  );
}
