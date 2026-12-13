"use client";

import { useId } from "react";
import { useRouter } from "next/navigation";
import type { BrowseStrings } from "@/i18n/browse";
import { selectClass } from "./FilterForm";
import { browseHref, unitFor, type Filters, type Sort } from "./params";

/** Changing the order navigates at once; the first page of the new order is shown. */
export function SortSelect({ s, filters }: { s: BrowseStrings; filters: Filters }) {
  const router = useRouter();
  const id = useId();
  const options: { value: Sort; label: string }[] = [
    { value: "newest", label: s.sortNewest },
    { value: "price_asc", label: s.sortPriceAsc },
    { value: "price_desc", label: s.sortPriceDesc },
    ...(unitFor(filters.category, filters.dealType) ? [{ value: "unit_price_asc" as const, label: s.sortUnitPrice }] : []),
  ];
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only sm:not-sr-only sm:shrink-0 sm:text-[15px] sm:font-semibold sm:text-ink-2">{s.sort}</label>
      <select
        id={id}
        value={filters.sort}
        onChange={(e) => router.push(browseHref({ ...filters, sort: e.target.value as Sort, page: 1 }), { scroll: false })}
        className={`${selectClass} h-12 w-auto text-base`}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}
