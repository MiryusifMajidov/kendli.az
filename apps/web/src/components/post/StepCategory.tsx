"use client";

import { Segmented } from "@/components/ui/Choice";
import type { PostStrings } from "@/i18n/post";
import type { Category, Draft, Errors } from "./model";
import { Group } from "./parts";

const TILES: { value: Category; image: string }[] = [
  { value: "land", image: "/images/rows.webp" },
  { value: "machinery", image: "/images/tractor.webp" },
  { value: "market", image: "/images/carrots.webp" },
  { value: "service", image: "/images/greenhouse.webp" },
];

export function StepCategory({ d, s, errors, onCategory, onDeal }: { d: Draft; s: PostStrings; errors: Errors; onCategory: (c: Category) => void; onDeal: (v: "sale" | "rent") => void }) {
  return (
    <div className="flex flex-col gap-8">
      <Group id="f-category" legend={s.chooseCategory} error={errors.category}>
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {TILES.map((tile) => {
            const selected = d.category === tile.value;
            return (
              <button
                key={tile.value}
                type="button"
                aria-pressed={selected}
                onClick={() => onCategory(tile.value)}
                className={`group relative overflow-hidden rounded-[var(--radius-card)] border-[3px] bg-white text-left transition ${selected ? "border-field shadow-md" : "border-transparent hover:border-line-strong"}`}
              >
                <span className="block aspect-[4/3] overflow-hidden bg-line">
                  <img src={tile.image} alt="" className="size-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                </span>
                <span className="flex flex-col gap-0.5 px-3 py-3 sm:px-4">
                  <span className="text-[17px] font-extrabold leading-tight sm:text-lg">{s[`cat_${tile.value}`]}</span>
                  <span className="text-[13px] text-muted sm:text-sm">{s[`catHint_${tile.value}`]}</span>
                </span>
                {selected && (
                  <span aria-hidden="true" className="absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-full bg-field text-white shadow">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Group>

      {d.category && d.category !== "service" && (
        <div className="flex max-w-md flex-col gap-2">
          <span id="deal-label" className="text-[15px] font-semibold">{s.dealType}</span>
          <Segmented
            label={s.dealType}
            value={d.dealType}
            onChange={onDeal}
            options={[
              { value: "sale", label: s.deal_sale },
              { value: "rent", label: s.deal_rent },
            ]}
          />
        </div>
      )}
    </div>
  );
}
