"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Segmented } from "@/components/ui/Choice";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import type { BrowseStrings } from "@/i18n/browse";
import { fill } from "@/i18n/browse";
import { browseHref, FEATURES, parseAmount, parseFilters, parseMoney, unitFor, type DealType, type Feature, type Filters } from "./params";
import { unitLabel } from "./summary";

interface District { id: number; name: string }

type RangeKey = "price" | "unitPrice" | "area";
const RANGE_FIELDS: Record<RangeKey, [keyof Filters, keyof Filters, number]> = {
  price: ["priceMin", "priceMax", 10_000_000],
  unitPrice: ["unitPriceMin", "unitPriceMax", 10_000_000],
  area: ["areaMinSot", "areaMaxSot", 1_000_000],
};

const str = (v: number | undefined) => (v === undefined ? "" : String(v).replace(".", ","));

export const selectClass =
  "h-14 w-full min-w-0 appearance-none rounded-2xl border-[1.5px] border-line-strong bg-white bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='%233e443c' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")] bg-[length:20px] bg-[right_14px_center] bg-no-repeat pl-4 pr-11 text-[17px] font-medium text-ink outline-none focus:border-field focus:ring-4 focus:ring-field/15";

/**
 * Browse filters. Submitting builds a clean URL and navigates; without JavaScript the same form falls back
 * to a plain GET to /elanlar, which the page parses the same way.
 */
export function FilterForm({ s, districts, filters, onDone }: { s: BrowseStrings; districts: District[]; filters: Filters; onDone?: () => void }) {
  const router = useRouter();
  const id = useId();
  const [dealType, setDealType] = useState<DealType | "">(filters.dealType ?? "");
  const [districtId, setDistrictId] = useState(filters.districtId ? String(filters.districtId) : "");
  const [values, setValues] = useState<Record<string, string>>({
    priceMin: str(filters.priceMin), priceMax: str(filters.priceMax),
    unitPriceMin: str(filters.unitPriceMin), unitPriceMax: str(filters.unitPriceMax),
    areaMinSot: str(filters.areaMinSot), areaMaxSot: str(filters.areaMaxSot),
  });
  const [features, setFeatures] = useState<Feature[]>(filters.features);
  const [errors, setErrors] = useState<Partial<Record<RangeKey, string>>>({});

  const unit = unitFor(filters.category, dealType || undefined);
  const isLand = filters.category === "land";
  const visible: RangeKey[] = ["price", ...(unit ? (["unitPrice"] as const) : []), ...(isLand ? (["area"] as const) : [])];

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const nextErrors: Partial<Record<RangeKey, string>> = {};
    for (const key of visible) {
      const [lo, hi, max] = RANGE_FIELDS[key];
      const a = values[lo].trim();
      const b = values[hi].trim();
      const parse = key === "area" ? parseAmount : parseMoney;
      const na = a ? parse(a, max) : undefined;
      const nb = b ? parse(b, max) : undefined;
      if ((a && na === undefined) || (b && nb === undefined)) nextErrors[key] = s.numberError;
      else if (na !== undefined && nb !== undefined && na > nb) nextErrors[key] = s.rangeError;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const raw: Record<string, string> = { ...values, dealType, districtId, features: features.join(",") };
    if (filters.q) raw.q = filters.q;
    if (filters.category) raw.category = filters.category;
    raw.sort = filters.sort;
    router.push(browseHref({ ...parseFilters(raw), page: 1 }), { scroll: true });
    onDone?.();
  }

  const clearHref = browseHref({ q: filters.q, category: filters.category, features: [], sort: "newest", page: 1 });
  const fieldLabel = (key: RangeKey) =>
    key === "price" ? s.price : key === "area" ? s.area : fill(s.unitPrice, { unit: unit ? unitLabel(s, unit) : "" });

  return (
    <form action="/elanlar" method="get" onSubmit={submit} noValidate className="flex flex-col gap-6">
      {filters.q && <input type="hidden" name="q" value={filters.q} />}
      {filters.category && <input type="hidden" name="category" value={filters.category} />}
      {filters.sort !== "newest" && <input type="hidden" name="sort" value={filters.sort} />}
      {dealType && <input type="hidden" name="dealType" value={dealType} />}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px] font-semibold text-ink">{s.dealType}</legend>
        <Segmented<DealType | "">
          label={s.dealType}
          value={dealType}
          onChange={setDealType}
          options={[{ value: "", label: s.dealAll }, { value: "sale", label: s.dealSale }, { value: "rent", label: s.dealRent }]}
        />
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-district`} className="text-[15px] font-semibold text-ink">{s.district}</label>
        <select id={`${id}-district`} name="districtId" value={districtId} onChange={(e) => setDistrictId(e.target.value)} className={selectClass}>
          <option value="">{s.allDistricts}</option>
          {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>

      {visible.map((key) => {
        const [lo, hi] = RANGE_FIELDS[key];
        const label = fieldLabel(key);
        const err = errors[key];
        const errId = `${id}-${key}-err`;
        return (
          <fieldset key={key} className="flex flex-col gap-2" aria-describedby={err ? errId : undefined}>
            <legend className="mb-2 text-[15px] font-semibold text-ink">{label}</legend>
            <div className="grid grid-cols-2 gap-2">
              {([lo, hi] as const).map((name, i) => (
                <Input
                  key={name}
                  name={name}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={i === 0 ? s.min : s.max}
                  aria-label={fill(i === 0 ? s.minLabel : s.maxLabel, { field: label })}
                  aria-describedby={err ? errId : undefined}
                  invalid={Boolean(err)}
                  value={values[name]}
                  onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
                />
              ))}
            </div>
            {err && <p id={errId} role="alert" className="text-sm font-semibold text-danger">{err}</p>}
          </fieldset>
        );
      })}

      {isLand && (
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-2 text-[15px] font-semibold text-ink">{s.landFeatures}</legend>
          {FEATURES.map((f) => (
            <label key={f} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-1 text-base text-ink hover:bg-ground">
              <input
                type="checkbox"
                name="features"
                value={f}
                checked={features.includes(f)}
                onChange={(e) => setFeatures((cur) => (e.target.checked ? [...cur, f] : cur.filter((x) => x !== f)))}
                className="size-6 shrink-0 accent-field"
              />
              {s[f]}
            </label>
          ))}
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg">{s.showResults}</Button>
        <ButtonLink href={clearHref} variant="ghost">{s.clearFilters}</ButtonLink>
      </div>
    </form>
  );
}
