"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { formatAzn } from "@sifte/shared";
import { buyPromotion } from "@/lib/actions/account";
import { Button, buttonClass } from "@/components/ui/Button";
import { errorText, fill, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";
import { networkFail } from "@/lib/network-fail";

type PromoType = "bump" | "vip7" | "vip30";

export function PromoteForm({
  listingId,
  prices,
  s,
  errors,
}: {
  listingId: string;
  prices: { type: PromoType; amountQ: number }[];
  s: AccountStrings;
  errors: AccountErrorStrings;
}) {
  const [type, setType] = useState<PromoType>(prices.find((p) => p.type === "vip7")?.type ?? prices[0]?.type ?? "bump");
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "paid" | "redirect">("idle");
  const [pending, start] = useTransition();
  const chosen = prices.find((p) => p.type === type);

  if (state === "paid") {
    return (
      <div role="status" className="flex flex-col items-center gap-4 py-6 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-field text-white" aria-hidden="true">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
        </span>
        <p className="text-xl font-extrabold">{s.promoSuccess}</p>
        <Link href="/kabinet" className={buttonClass("primary", "lg")}>{s.backToDashboard}</Link>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await buyPromotion(listingId, type).catch(networkFail);
          if (!r.ok) setError(errorText(errors, r.code));
          else if ("paid" in r) setState("paid");
          else {
            setState("redirect");
            window.location.assign(r.checkoutUrl);
          }
        });
      }}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-semibold">{s.promoChoose}</legend>
        {prices.map((p) => {
          const selected = p.type === type;
          return (
            <label
              key={p.type}
              className={`flex min-h-[84px] cursor-pointer items-center gap-4 rounded-2xl border-[1.5px] p-4 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-field/25 ${selected ? (p.type === "bump" ? "border-field bg-field-soft" : "border-wheat bg-[#fdf3dc]") : "border-line-strong bg-white hover:bg-ground"}`}
            >
              <input type="radio" name="promo" value={p.type} checked={selected} onChange={() => setType(p.type)} className="sr-only" />
              <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${selected ? "border-field" : "border-line-strong"}`}>
                {selected && <span className="size-3 rounded-full bg-field" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-2 text-lg font-extrabold">
                  {p.type !== "bump" && <span className="rounded-md bg-wheat px-1.5 text-[11px] font-extrabold uppercase leading-5 text-ink">VIP</span>}
                  {s[`promo_${p.type}`]}
                </span>
                <span className="text-base text-ink-2">{s[`promo_${p.type}_desc`]}</span>
              </span>
              <span className="shrink-0 text-xl font-extrabold tabular-nums">{formatAzn(p.amountQ)}</span>
            </label>
          );
        })}
      </fieldset>
      {error && <p role="alert" className="rounded-2xl bg-[#fde7e4] p-4 text-base font-semibold text-danger">{error}</p>}
      {state === "redirect" && <p role="status" className="text-base font-semibold text-ink-2">{s.promoRedirect}</p>}
      <Button type="submit" size="lg" disabled={pending || !chosen || state === "redirect"} aria-busy={pending || undefined}>
        {pending ? s.paying : fill(s.pay, { price: chosen ? formatAzn(chosen.amountQ) : "" })}
      </Button>
    </form>
  );
}
