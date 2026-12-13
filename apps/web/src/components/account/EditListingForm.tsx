"use client";

import Link from "next/link";
import { useId, useMemo, useState, useTransition } from "react";
import { derivePrice, formatAzn } from "@kendli/shared";
import { editListing, type EditListingInput } from "@/lib/actions/account";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Segmented } from "@/components/ui/Choice";
import { errorText, fill, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";
import type { ListingStatus } from "./StatusBadge";

export interface EditableListing {
  id: string;
  title: string;
  description: string;
  dealType: "sale" | "rent";
  status: ListingStatus;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  quantity: string | null;
}

/** "1 200,50" → 120050 qəpik; NaN for anything that is not a positive amount. */
function toQ(raw: string): number {
  const n = Number(raw.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : NaN;
}

function toNumber(raw: string): number {
  const n = Number(raw.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

function manat(q: number | null): string {
  if (q == null) return "";
  return (q / 100).toFixed(q % 100 === 0 ? 0 : 2).replace(".", ",");
}

export function EditListingForm({
  listing,
  unit,
  s,
  errors,
}: {
  listing: EditableListing;
  /** Localized name of the seller's unit, or null when the listing is priced as a single item. */
  unit: string | null;
  s: AccountStrings;
  errors: AccountErrorStrings;
}) {
  const ids = useId();
  const textLocked = listing.status === "sold";
  const originalQty = listing.quantity != null ? Number(listing.quantity) : null;

  const [title, setTitle] = useState(listing.title);
  const [description, setDescription] = useState(listing.description);
  const [dealType, setDealType] = useState(listing.dealType);
  const [mode, setMode] = useState<"total" | "unit">("total");
  const [amount, setAmount] = useState(manat(listing.priceTotalQ));
  const [quantity, setQuantity] = useState(originalQty != null ? String(originalQty).replace(".", ",") : "1");
  const [fieldErrors, setFieldErrors] = useState<{ title?: string; description?: string; price?: string }>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const qty = unit ? toNumber(quantity) : 1;
  const derived = useMemo(() => derivePrice({ mode: unit ? mode : "total", amountQ: toQ(amount), quantity: qty }), [unit, mode, amount, qty]);
  const textChanged = title.trim() !== listing.title || description.trim() !== listing.description;
  const priceChanged =
    derived !== null &&
    (derived.totalQ !== listing.priceTotalQ || (unit !== null && (derived.unitQ !== listing.priceUnitQ || qty !== originalQty)));

  function switchMode(next: "total" | "unit") {
    // Keep the numbers consistent: show the matching amount for the newly chosen mode.
    if (derived) setAmount(manat(next === "total" ? derived.totalQ : derived.unitQ));
    setMode(next);
  }

  function submit() {
    setMsg(null);
    const errs: typeof fieldErrors = {};
    const t = title.trim();
    const d = description.trim();
    if (!textLocked && (t.length < 3 || t.length > 60)) errs.title = s.titleInvalid;
    if (!textLocked && d.length > 1000) errs.description = s.descriptionInvalid;
    // An empty amount is only allowed when the listing had no price (negotiable): the API cannot clear a price.
    if (!derived && (amount.trim() !== "" || listing.priceTotalQ != null)) errs.price = s.calcInvalid;
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;

    const input: EditListingInput = {};
    if (!textLocked && t !== listing.title) input.title = t;
    if (!textLocked && d !== listing.description) input.description = d;
    if (dealType !== listing.dealType) input.dealType = dealType;
    if (priceChanged && derived) {
      input.price = unit ? { mode, amountQ: toQ(amount), quantity: qty } : { mode: "total", amountQ: derived.totalQ, quantity: originalQty ?? 1 };
    }
    if (Object.keys(input).length === 0) {
      setMsg({ ok: true, text: s.nothingChanged });
      return;
    }
    start(async () => {
      const r = await editListing(listing.id, input);
      if (r.ok) setMsg({ ok: true, text: r.status === "pending" && listing.status !== "pending" ? s.savedPending : s.savedOk });
      else setMsg({ ok: false, text: errorText(errors, r.code) });
    });
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {textLocked ? (
        <p className="rounded-2xl bg-[#ece9e1] p-4 text-base font-semibold text-ink-2">{s.soldLocked}</p>
      ) : (
        (listing.status === "active" || listing.status === "rejected") && (
          <p role={textChanged ? "status" : undefined} className={`flex items-start gap-3 rounded-2xl p-4 text-base font-semibold leading-snug ${textChanged ? "bg-[#fff1d6] text-[#7a4e00]" : "bg-ground text-ink-2"}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="mt-0.5 shrink-0">
              <path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3M12 9v4M12 17h.01" />
            </svg>
            {s.reviewWarning}
          </p>
        )
      )}

      <Field label={s.fieldTitle} htmlFor={`${ids}-title`} hint={`${s.fieldTitleHint} · ${title.trim().length}/60`} error={fieldErrors.title}>
        <Input id={`${ids}-title`} value={title} maxLength={60} disabled={textLocked} invalid={!!fieldErrors.title} onChange={(e) => setTitle(e.target.value)} />
      </Field>

      <Field label={s.fieldDescription} htmlFor={`${ids}-desc`} hint={`${s.fieldDescriptionHint} · ${description.trim().length}/1000`} error={fieldErrors.description}>
        <Textarea id={`${ids}-desc`} rows={6} value={description} maxLength={1000} disabled={textLocked} aria-invalid={!!fieldErrors.description || undefined} onChange={(e) => setDescription(e.target.value)} />
      </Field>

      <div className="flex flex-col gap-2">
        <span className="text-base font-semibold">{s.fieldDeal}</span>
        <Segmented
          label={s.fieldDeal}
          value={dealType}
          onChange={setDealType}
          options={[
            { value: "sale", label: s.dealSale },
            { value: "rent", label: s.dealRent },
          ]}
        />
      </div>

      <fieldset className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-line p-4 sm:p-5">
        <legend className="px-1 text-base font-extrabold">{s.colPrice}</legend>
        {unit && (
          <div className="flex flex-col gap-2">
            <span className="text-base font-semibold">{s.priceModeLabel}</span>
            <Segmented
              label={s.priceModeLabel}
              value={mode}
              onChange={switchMode}
              options={[
                { value: "total", label: s.priceModeTotal },
                { value: "unit", label: fill(s.priceModeUnit, { unit }) },
              ]}
            />
          </div>
        )}
        <div className={`grid gap-4 ${unit ? "sm:grid-cols-2" : ""}`}>
          <Field label={unit && mode === "unit" ? `${fill(s.priceModeUnit, { unit })}, ₼` : s.fieldAmount} htmlFor={`${ids}-amount`} error={fieldErrors.price}>
            <Input id={`${ids}-amount`} inputMode="decimal" value={amount} invalid={!!fieldErrors.price} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,\s]/g, ""))} />
          </Field>
          {unit && (
            <Field label={fill(s.fieldQuantity, { unit })} htmlFor={`${ids}-qty`}>
              <Input id={`${ids}-qty`} inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/[^\d.,]/g, ""))} />
            </Field>
          )}
        </div>
        <div aria-live="polite" className="rounded-2xl bg-field-soft p-4">
          {derived ? (
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <p>
                <span className="text-sm font-semibold text-field-dark">{s.calcTotal}: </span>
                <span className="text-2xl font-extrabold text-ink">{formatAzn(derived.totalQ)}</span>
              </p>
              {unit && (
                <p className="text-lg font-bold text-field">
                  {fill(s.calcUnit, { unit })}: {formatAzn(derived.unitQ)}
                </p>
              )}
            </div>
          ) : (
            <p className="text-base font-semibold text-ink-2">{amount.trim() === "" && listing.priceTotalQ == null ? s.calcEmpty : s.calcInvalid}</p>
          )}
        </div>
      </fieldset>

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`rounded-2xl p-4 text-base font-semibold ${msg.ok ? "bg-field-soft text-field-dark" : "bg-[#fde7e4] text-danger"}`}>
          {msg.text}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Link href="/kabinet" className={buttonClass("secondary", "lg")}>{s.backToDashboard}</Link>
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending || undefined} className="sm:ml-auto">
          {pending ? s.saving : s.saveChanges}
        </Button>
      </div>
    </form>
  );
}
