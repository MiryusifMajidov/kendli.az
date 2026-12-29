"use client";

import { formatAzn, UNITS } from "@sifte/shared";
import { Chip, Segmented } from "@/components/ui/Choice";
import { Field, Input, Textarea } from "@/components/ui/Field";
import type { PostStrings } from "@/i18n/post";
import { parseManatToQ } from "@/lib/money";
import {
  DESC_MAX,
  fmt,
  isNegotiable,
  LAND_FEATURES,
  livePrice,
  needsType,
  OTHER_MAX,
  priceShape,
  TITLE_MAX,
  typeName,
  typesFor,
  unitName,
  unitPriceLabel,
  unitShort,
  type Draft,
  type Errors,
  type Lang,
  type ListingType,
} from "./model";
import { Counter, Group, NumberInput, Toggle } from "./parts";

interface Props {
  d: Draft;
  set: (patch: Partial<Draft>) => void;
  s: PostStrings;
  errors: Errors;
  types: ListingType[];
  lang: Lang;
}

/** How many units the example line multiplies by: "7 gün = 1 750 ₼". */
const EXAMPLE_N: Record<string, number> = { saat: 8, gun: 7, ay: 3, sot: 10, ha: 5 };

export function StepDetails(props: Props) {
  const { d, set, s, errors } = props;
  const category = d.category!;
  return (
    <div className="flex flex-col gap-7">
      {category === "market" && (
        <div className="flex max-w-md flex-col gap-2">
          <span className="text-[15px] font-semibold">{s.marketKind}</span>
          <Segmented
            label={s.marketKind}
            value={d.marketKind}
            onChange={(v) => set({ marketKind: v, typeId: null, otherText: "", priceMode: "total" })}
            options={[
              { value: "product", label: s.kind_product },
              { value: "animal", label: s.kind_animal },
            ]}
          />
        </div>
      )}

      {needsType(d) && <TypeChips {...props} />}

      {category === "market" && d.marketKind === "product" && (
        <Field label={s.productName} htmlFor="f-productName" error={errors.productName} hint={s.productNameHint}>
          <Input id="f-productName" value={d.productName} maxLength={60} invalid={!!errors.productName} onChange={(e) => set({ productName: e.target.value })} />
        </Field>
      )}

      <Field
        label={s.title}
        htmlFor="f-title"
        error={errors.title}
        hint={
          <span className="flex justify-between gap-3">
            <span>{s[`titleHint_${category}`]}</span>
            <Counter value={d.title.length} max={TITLE_MAX} template={s.titleCounter} />
          </span>
        }
      >
        <Input id="f-title" value={d.title} maxLength={TITLE_MAX} invalid={!!errors.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>

      {category === "land" && <LandFields {...props} />}
      {category === "market" && (d.marketKind === "product" ? <ProductFields {...props} /> : <AnimalFields {...props} />)}
      {category === "machinery" && <MachineryFields {...props} />}
      {category === "service" && (
        <Toggle on={d.ownEquipment} onChange={(v) => set({ ownEquipment: v })}>{s.ownEquipment}</Toggle>
      )}

      <PriceBlock {...props} />

      <Field
        label={`${s.description} (${s.optional})`}
        htmlFor="f-description"
        error={errors.description}
        hint={
          <span className="flex justify-between gap-3">
            <span>{s.descriptionHint}</span>
            <Counter value={d.description.length} max={DESC_MAX} template={s.descCounter} />
          </span>
        }
      >
        <Textarea id="f-description" rows={5} value={d.description} maxLength={DESC_MAX} aria-invalid={!!errors.description || undefined} onChange={(e) => set({ description: e.target.value })} />
      </Field>
    </div>
  );
}

function TypeChips({ d, set, s, errors, types, lang }: Props) {
  const list = typesFor(types, d);
  const chosen = list.find((t) => t.id === d.typeId);
  const legend = d.category === "market" ? s.animalType : d.category === "service" ? s.serviceType : s.type;
  return (
    <div className="flex flex-col gap-3">
      <Group id="f-typeId" legend={legend} error={errors.typeId}>
        <div className="flex flex-wrap gap-2">
          {list.map((t) => (
            <Chip key={t.id} selected={d.typeId === t.id} onClick={() => set({ typeId: t.id })}>{typeName(t, lang)}</Chip>
          ))}
        </div>
      </Group>
      {chosen?.isOther && (
        <Field label={s.otherText} htmlFor="f-otherText" error={errors.otherText}>
          <Input id="f-otherText" value={d.otherText} maxLength={OTHER_MAX} invalid={!!errors.otherText} onChange={(e) => set({ otherText: e.target.value })} />
        </Field>
      )}
    </div>
  );
}

function LandFields({ d, set, s, errors }: Props) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Field label={s.area} htmlFor="f-area" error={errors.area}>
          <NumberInput id="f-area" value={d.area} invalid={!!errors.area} onChange={(e) => set({ area: e.target.value })} />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-[15px] font-semibold">{s.unitLabel}</span>
          <Segmented label={s.unitLabel} value={d.landUnit} onChange={(v) => set({ landUnit: v })} options={UNITS.land.map((u) => ({ value: u, label: unitName(u, s) }))} />
        </div>
      </div>
      <Group id="f-features" legend={s.features}>
        <div className="flex flex-wrap gap-2">
          {LAND_FEATURES.map((f) => (
            <Toggle key={f} on={d.features[f]} onChange={(v) => set({ features: { ...d.features, [f]: v } })}>{s[`feat_${f}`]}</Toggle>
          ))}
        </div>
      </Group>
    </>
  );
}

function ProductFields({ d, set, s, errors }: Props) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Field label={s.quantity} htmlFor="f-productQty" error={errors.productQty}>
          <NumberInput id="f-productQty" value={d.productQty} invalid={!!errors.productQty} onChange={(e) => set({ productQty: e.target.value })} />
        </Field>
        <Group id="f-productUnit" legend={s.unitLabel}>
          <div className="flex flex-wrap gap-2">
            {UNITS.product.map((u) => (
              <Chip key={u} selected={d.productUnit === u} onClick={() => set({ productUnit: u })}>{unitName(u, s)}</Chip>
            ))}
          </div>
        </Group>
      </div>
      <div className="flex max-w-md flex-col gap-2">
        <span className="text-[15px] font-semibold">{s.saleKind}</span>
        <Segmented
          label={s.saleKind}
          value={d.wholesale ? "w" : "r"}
          onChange={(v) => set({ wholesale: v === "w" })}
          options={[
            { value: "r", label: s.retail },
            { value: "w", label: s.wholesale },
          ]}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
        <Field label={`${s.minOrder} (${s.optional})`} htmlFor="f-minOrder" error={errors.minOrder} hint={s.minOrderHint}>
          <Input id="f-minOrder" value={d.minOrder} maxLength={30} invalid={!!errors.minOrder} onChange={(e) => set({ minOrder: e.target.value })} />
        </Field>
        <div className="sm:pb-7">
          <Toggle on={d.delivery} onChange={(v) => set({ delivery: v })}>{s.delivery}</Toggle>
        </div>
      </div>
    </>
  );
}

function AnimalFields({ d, set, s, errors }: Props) {
  return (
    <>
      <Field label={s.headCount} htmlFor="f-headCount" error={errors.headCount}>
        <NumberInput id="f-headCount" decimal={false} value={d.headCount} invalid={!!errors.headCount} onChange={(e) => set({ headCount: e.target.value })} className="max-w-[200px]" />
      </Field>
      <Group id="f-animal" legend={`${s.details} (${s.optional})`}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={s.breed} htmlFor="f-breed">
            <Input id="f-breed" value={d.breed} maxLength={40} onChange={(e) => set({ breed: e.target.value })} />
          </Field>
          <Field label={s.ageMonths} htmlFor="f-ageMonths" error={errors.ageMonths}>
            <NumberInput id="f-ageMonths" decimal={false} value={d.ageMonths} invalid={!!errors.ageMonths} onChange={(e) => set({ ageMonths: e.target.value })} />
          </Field>
          <Field label={s.weight} htmlFor="f-weightKg" error={errors.weightKg}>
            <NumberInput id="f-weightKg" decimal={false} value={d.weightKg} invalid={!!errors.weightKg} onChange={(e) => set({ weightKg: e.target.value })} />
          </Field>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Chip selected={d.sex === "male"} onClick={() => set({ sex: d.sex === "male" ? "" : "male" })}>{s.sex_male}</Chip>
          <Chip selected={d.sex === "female"} onClick={() => set({ sex: d.sex === "female" ? "" : "female" })}>{s.sex_female}</Chip>
          <Toggle on={d.vaccinated} onChange={(v) => set({ vaccinated: v })}>{s.vaccinated}</Toggle>
        </div>
      </Group>
    </>
  );
}

function MachineryFields({ d, set, s, errors }: Props) {
  return (
    <Group id="f-machinery" legend={`${s.details} (${s.optional})`}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={s.brand} htmlFor="f-brand">
          <Input id="f-brand" value={d.brand} maxLength={40} onChange={(e) => set({ brand: e.target.value })} />
        </Field>
        <Field label={s.model} htmlFor="f-model">
          <Input id="f-model" value={d.model} maxLength={40} onChange={(e) => set({ model: e.target.value })} />
        </Field>
        <Field label={s.year} htmlFor="f-year" error={errors.year}>
          <NumberInput id="f-year" decimal={false} maxLength={4} value={d.year} invalid={!!errors.year} onChange={(e) => set({ year: e.target.value })} />
        </Field>
        <Field label={s.engineHours} htmlFor="f-engineHours" error={errors.engineHours}>
          <NumberInput id="f-engineHours" decimal={false} value={d.engineHours} invalid={!!errors.engineHours} onChange={(e) => set({ engineHours: e.target.value })} />
        </Field>
      </div>
      <p className="mt-3 text-[15px] font-semibold">{s.condition}</p>
      <div className="flex flex-wrap gap-2">
        {(["new", "used", "repair"] as const).map((c) => (
          <Chip key={c} selected={d.condition === c} onClick={() => set({ condition: d.condition === c ? "" : c })}>{s[`cond_${c}`]}</Chip>
        ))}
      </div>
    </Group>
  );
}

function PriceBlock({ d, set, s, errors }: Props) {
  const { quantity, unit, priceMode } = priceShape(d);
  const price = livePrice(d);
  const category = d.category!;
  const rent = category === "machinery" && d.dealType === "rent";
  const unitSelectable = rent || category === "service";
  const hasMode = category === "land" || category === "market";

  const amountLabel = hasMode
    ? priceMode === "total"
      ? category === "land" ? s.priceTotal_land : s.priceTotal_market
      : unitPriceLabel(unit, s)
    : category === "machinery" && !rent
      ? s.salePrice
      : unitPriceLabel(unit, s);

  const negotiable = isNegotiable(d);
  const amountQ = parseManatToQ(d.amount);
  let line: string | null = null;
  if (hasMode && price) {
    line = priceMode === "total"
      ? fmt(s.unitIs, { unit: unitName(unit, s), price: formatAzn(price.unitQ) })
      : fmt(s.totalIs, { quantity: String(quantity).replace(".", ","), unit: unitShort(unit, s), price: formatAzn(price.totalQ) });
  } else if (unitSelectable && EXAMPLE_N[unit] && amountQ > 0) {
    line = fmt(s.exampleIs, { n: EXAMPLE_N[unit], unit: unitShort(unit, s), price: formatAzn(amountQ * EXAMPLE_N[unit]) });
  }
  // The amount as it was understood comes first: "45.000" shows as "45 000 ₼".
  if (amountQ > 0) line = [formatAzn(amountQ), line].filter(Boolean).join(" · ");

  return (
    <section aria-labelledby="price-h" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 sm:p-5">
      <h3 id="price-h" className="text-lg font-extrabold">{s.price}</h3>

      {hasMode && (
        <Segmented
          label={s.price}
          value={priceMode}
          onChange={(v) => set({ priceMode: v })}
          options={[
            { value: "total", label: category === "land" ? s.priceTotal_land : s.priceTotal_market },
            { value: "unit", label: unitPriceLabel(unit, s) },
          ]}
        />
      )}

      {category === "service" && <Toggle on={d.negotiable} onChange={(v) => set({ negotiable: v, amount: d.amount })}>{s.negotiableToggle}</Toggle>}

      {unitSelectable && !negotiable && (
        <div className="flex flex-col gap-2">
          <span className="text-[15px] font-semibold">{rent ? s.rentPer : s.priceBasis}</span>
          <Segmented
            label={rent ? s.rentPer : s.priceBasis}
            value={rent ? d.rentUnit : d.serviceUnit}
            onChange={(v) => (rent ? set({ rentUnit: v as Draft["rentUnit"] }) : set({ serviceUnit: v as Draft["serviceUnit"] }))}
            options={(rent ? UNITS.machineryRent : UNITS.service).map((u) => ({ value: u as string, label: unitName(u, s) }))}
          />
        </div>
      )}

      {negotiable ? (
        <p className="text-[15px] text-ink-2">{s.negotiableHint}</p>
      ) : (
        <>
          <Field label={`${amountLabel} (₼)`} htmlFor="f-amount" error={errors.amount}>
            <NumberInput id="f-amount" value={d.amount} suffix="₼" invalid={!!errors.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          <p aria-live="polite" className="min-h-6 text-[17px] font-bold text-field">{line ?? ""}</p>
        </>
      )}

      {rent && <Toggle on={d.withDriver} onChange={(v) => set({ withDriver: v })}>{s.withDriver}</Toggle>}
    </section>
  );
}
