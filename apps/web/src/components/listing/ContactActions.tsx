"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { errorText, type ListingStrings } from "@/i18n/listing";
import { networkFail, networkFailUnlessRedirect } from "@/lib/network-fail";
import { recordView, revealContact, startConversation } from "./actions";
import { MessageIcon, PhoneIcon, WhatsAppIcon } from "./Icons";
import type { Result } from "./types";

const BIG = "inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-lg font-bold transition active:scale-[0.98] disabled:cursor-not-allowed";

/**
 * "Nömrəni göstər", WhatsApp and "Mesaj yaz". The phone is fetched only on tap; when the API does not
 * offer phone reveal yet the buttons turn into a disabled "Tezliklə" state. A seller without a number is
 * reached by chat only, so "Mesaj yaz" becomes the main button.
 */
export function ContactActions({ listingId, hasPhone, s }: { listingId: string; hasPhone: boolean; s: ListingStrings }) {
  const [canCall, setCanCall] = useState(hasPhone);
  const [contact, setContact] = useState<{ phone: string; whatsappUrl: string } | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [msgState, msgAction, msgPending] = useActionState<Result | null, FormData>(() => startConversation(listingId).catch(networkFailUnlessRedirect), null);

  function reveal(channel: "phone" | "whatsapp") {
    setError(null);
    startTransition(async () => {
      const r = await revealContact(listingId, channel).catch(networkFail);
      if (r.ok) {
        setContact({ phone: r.phone, whatsappUrl: r.whatsappUrl });
        if (channel === "whatsapp") window.open(r.whatsappUrl, "_blank", "noopener,noreferrer");
      } else if (r.code === "unavailable") setUnavailable(true);
      else {
        if (r.code === "no_phone") setCanCall(false);
        setError(errorText(s, r.code));
      }
    });
  }

  const pretty = contact?.phone.replace(/^\+994(\d{2})(\d{3})(\d{2})(\d{2})$/, "+994 $1 $2 $3 $4");

  return (
    <div className="flex flex-col gap-2.5">
      {!canCall ? null : contact ? (
        <a href={`tel:${contact.phone}`} className={`${BIG} bg-field text-white hover:bg-field-dark`}>
          <PhoneIcon size={22} />
          <span dir="ltr">{pretty}</span>
        </a>
      ) : (
        <button type="button" onClick={() => reveal("phone")} disabled={pending || unavailable} className={`${BIG} bg-field text-white hover:bg-field-dark disabled:bg-line-strong disabled:text-muted`}>
          <PhoneIcon size={22} />
          {unavailable ? `${s.showPhone} · ${s.soon}` : s.showPhone}
        </button>
      )}
      {!canCall ? null : contact ? (
        <a href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer" className={`${BIG} bg-[#1f8f4e] text-white hover:brightness-95`}>
          <WhatsAppIcon size={22} />
          {s.whatsapp}
        </a>
      ) : (
        <button type="button" onClick={() => reveal("whatsapp")} disabled={pending || unavailable} className={`${BIG} border-[1.5px] border-[#1f8f4e] bg-white text-[#17703d] hover:bg-field-soft disabled:border-line-strong disabled:text-muted`}>
          <WhatsAppIcon size={22} />
          {unavailable ? `${s.whatsapp} · ${s.soon}` : s.whatsapp}
        </button>
      )}
      <form action={msgAction}>
        <button type="submit" disabled={msgPending} className={`${BIG} ${canCall ? "border-[1.5px] border-line-strong bg-white text-ink hover:bg-ground" : "bg-field text-white hover:bg-field-dark"} disabled:opacity-60`}>
          <MessageIcon size={22} />
          {s.writeMessage}
        </button>
      </form>
      {(error || (msgState && !msgState.ok)) && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error ?? (msgState && !msgState.ok ? errorText(s, msgState.code) : null)}
        </p>
      )}
      {unavailable && <p className="text-[13px] text-muted">{errorText(s, "unavailable")}</p>}
    </div>
  );
}

/** Counts one view after the page is shown in a real browser (never during server rendering). */
export function ViewTracker({ listingId }: { listingId: string }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void recordView(listingId);
  }, [listingId]);
  return null;
}
