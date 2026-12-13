import { fmt, type ListingStrings } from "@/i18n/listing";
import { quantityText, unitName } from "./format";
import type { ListingFull } from "./types";

type Row = [label: string, value: string];

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Category-specific facts as label/value pairs; empty fields are left out. */
export function specRows(data: ListingFull, s: ListingStrings, lang: "az" | "ru", districtName: string | null): Row[] {
  const { listing: l, details: d0 } = data;
  const d = d0 ?? {};
  const rows: Row[] = [];
  const add = (label: string, value: string | null | undefined) => { if (value) rows.push([label, value]); };
  const bool = (v: unknown, yes = s.yesShort, no = s.noShort) => (typeof v === "boolean" ? (v ? yes : no) : null);
  const typeName = data.otherText || (data.type ? (lang === "ru" ? data.type.nameRu : data.type.nameAz) : null);
  const qty = quantityText(s, l.quantity, l.unit, lang);
  const nf = (n: number) => n.toLocaleString(lang === "ru" ? "ru-RU" : "az-AZ");

  add(s.spec_dealType, l.dealType === "rent" ? s.rent : s.sale);
  add(s.spec_type, typeName);

  switch (l.category) {
    case "land":
      add(s.spec_area, qty);
      add(s.spec_propertyType, str(d.propertyType));
      add(s.spec_landCategory, str(d.landCategory));
      add(s.spec_water, bool(d.hasWater, s.yes, s.no));
      add(s.spec_document, bool(d.hasDocument, s.yes, s.no));
      add(s.spec_road, bool(d.nearRoad));
      add(s.spec_power, bool(d.hasPower, s.yes, s.no));
      break;
    case "machinery": {
      add(s.spec_brand, str(d.brand));
      add(s.spec_model, str(d.model));
      const year = num(d.year);
      add(s.spec_year, year ? String(year) : null);
      const cond = str(d.condition);
      add(s.spec_condition, cond === "new" ? s.cond_new : cond === "used" ? s.cond_used : cond === "repair" ? s.cond_repair : cond);
      const hours = num(d.engineHours);
      add(s.spec_engineHours, hours != null ? nf(hours) : null);
      add(s.spec_withDriver, bool(d.withDriver));
      break;
    }
    case "market": {
      if (d.kind === "animal") {
        add(s.spec_breed, str(d.breed));
        const age = num(d.ageMonths);
        add(s.spec_age, age != null ? fmt(s.spec_ageMonths, { n: age }) : null);
        add(s.spec_sex, d.sex === "male" ? s.spec_male : d.sex === "female" ? s.spec_female : null);
        const w = num(d.weightKg);
        add(s.spec_weight, w != null ? `${nf(w)} ${s.unit_kq}` : null);
        add(s.spec_vaccinated, bool(d.vaccinated));
      } else {
        add(s.spec_product, str(d.productName));
      }
      add(s.spec_quantity, qty);
      add(s.spec_wholesale, bool(d.wholesale));
      add(s.spec_minOrder, str(d.minOrder));
      add(s.spec_delivery, bool(d.delivery, s.yes, s.no));
      break;
    }
    case "service": {
      const basis = str(d.priceBasis) ?? l.unit;
      add(s.spec_priceBasis, basis ? fmt(s.spec_basisPer, { unit: unitName(s, basis) }) : null);
      add(s.spec_ownEquipment, bool(d.ownEquipment));
      break;
    }
  }
  add(s.spec_district, districtName);
  add(s.spec_village, l.village);
  return rows;
}

export function Specs({ rows, title }: { rows: Row[]; title: string }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="specs-title" className="rounded-3xl border border-line bg-white p-5 sm:p-6">
      <h2 id="specs-title" className="text-2xl font-extrabold tracking-tight">{title}</h2>
      <dl className="mt-4 grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
            <dt className="text-[15px] text-muted">{label}</dt>
            <dd className="text-right text-base font-bold">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
