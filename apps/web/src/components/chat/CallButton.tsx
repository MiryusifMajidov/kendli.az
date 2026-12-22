"use client";

import { useState, useTransition } from "react";
import { inboxError, type InboxStrings } from "@/i18n/inbox";
import { callSellerPhone } from "./actions";
import type { Lang } from "./format";

const TEXT: Record<Lang, Record<"calling" | "not_seller" | "no_phone" | "unavailable" | "listing_not_found" | "contact_rate_limited" | "demo_listing" | "auth", string>> = {
  az: {
    calling: "Nömrə alınır…",
    not_seller: "Alıcının nömrəsi göstərilmir. Ona mesajla yazın.",
    no_phone: "Satıcı nömrəsini yazmayıb. Mesajla yazın.",
    unavailable: "Satıcının nömrəsi hələ göstərilmir. Mesajla yazın.",
    listing_not_found: "Elan artıq aktiv deyil, nömrə göstərilmir.",
    contact_rate_limited: "Çox nömrə açdınız. Bir saat sonra yenidən yoxlayın.",
    demo_listing: "Bu nümunə elandır, satıcının nömrəsi yoxdur.",
    auth: "Yenidən daxil olun.",
  },
  ru: {
    calling: "Получаем номер…",
    not_seller: "Номер покупателя не показывается. Напишите ему сообщение.",
    no_phone: "Продавец не указал номер. Напишите сообщение.",
    unavailable: "Номер продавца пока не показывается. Напишите сообщение.",
    listing_not_found: "Объявление больше не активно, номер не показывается.",
    contact_rate_limited: "Вы открыли слишком много номеров. Попробуйте через час.",
    demo_listing: "Это пример объявления, у продавца нет номера.",
    auth: "Войдите заново.",
  },
};

function PhoneIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

/**
 * "Zəng et" in the thread header: reveals the seller's phone through the contact endpoint, then opens
 * the dialer. Errors (buyer side, rate limit, inactive listing) appear in a small note under the header.
 */
export function CallButton({ listingId, otherUserId, s, lang }: { listingId: string; otherUserId: string; s: InboxStrings; lang: Lang }) {
  const [pending, startTransition] = useTransition();
  const [phone, setPhone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = TEXT[lang];

  function call() {
    if (phone) {
      window.location.href = `tel:${phone}`;
      return;
    }
    setError(null);
    startTransition(async () => {
      const r = await callSellerPhone(listingId, otherUserId).catch(() => ({ ok: false as const, code: "network" }));
      if (r.ok) {
        setPhone(r.phone);
        window.location.href = `tel:${r.phone}`;
      } else {
        setError(r.code in t ? t[r.code as keyof typeof t] : inboxError(s, r.code));
      }
    });
  }

  const label = pending ? t.calling : phone ? `${s.call}: ${phone}` : s.call;
  return (
    <span className="relative shrink-0">
      <button
        type="button"
        onClick={call}
        disabled={pending}
        aria-label={label}
        aria-busy={pending || undefined}
        className="grid size-12 place-items-center rounded-full border border-line text-field hover:bg-field-soft disabled:opacity-60 sm:inline-flex sm:h-12 sm:w-auto sm:items-center sm:gap-2 sm:rounded-2xl sm:border-[1.5px] sm:px-3 sm:text-sm sm:font-bold"
      >
        <PhoneIcon />
        <span className="hidden sm:inline">{s.call}</span>
      </button>
      {error && (
        <span role="alert" className="absolute right-0 top-full z-20 mt-2 w-64 rounded-xl border border-line bg-white p-3 text-sm font-semibold text-danger shadow-lg">
          {error}
        </span>
      )}
    </span>
  );
}
