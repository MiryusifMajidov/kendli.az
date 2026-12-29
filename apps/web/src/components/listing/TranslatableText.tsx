"use client";

import { useState, useTransition } from "react";
import { errorText, type ListingStrings } from "@/i18n/listing";
import { networkFail } from "@/lib/network-fail";
import { translateListing } from "./actions";
import { LanguagesIcon } from "./Icons";

/** Description with a "Tərcümə et" toggle. Text is rendered as plain text, never as HTML. */
export function TranslatableText({ listingId, text, target, emptyText, s }: { listingId: string; text: string; target: "az" | "ru"; emptyText: string; s: ListingStrings }) {
  const [translated, setTranslated] = useState<{ title?: string; text: string } | null>(null);
  const [showing, setShowing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onClick() {
    setError(null);
    if (showing) return setShowing(false);
    if (translated) return setShowing(true);
    startTransition(async () => {
      const r = await translateListing(listingId, target).catch(networkFail);
      if (r.ok) {
        setTranslated({ title: r.title, text: r.text });
        setShowing(true);
      } else setError(errorText(s, r.code));
    });
  }

  const body = showing && translated ? translated.text : text;
  return (
    <div className="flex flex-col gap-3">
      {showing && translated?.title && <p className="text-lg font-bold">{translated.title}</p>}
      {body ? <p className="max-w-[72ch] whitespace-pre-line break-words text-[17px] leading-relaxed text-ink">{body}</p> : <p className="text-muted">{emptyText}</p>}
      {showing && <p className="text-sm text-muted">{s.translatedNote}</p>}
      <div>
        <button type="button" onClick={onClick} disabled={pending} aria-pressed={showing} className="inline-flex h-11 items-center gap-2 rounded-full border-[1.5px] border-line-strong bg-white px-4 text-[15px] font-bold text-ink hover:bg-ground disabled:opacity-60">
          <LanguagesIcon size={20} />
          {pending ? s.translating : showing ? s.showOriginal : s.translate}
        </button>
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
