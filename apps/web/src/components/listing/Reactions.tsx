"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { errorText, type ListingStrings } from "@/i18n/listing";
import { recordEvent, setReaction } from "./actions";
import { BookmarkIcon, HeartIcon, ShareIcon } from "./Icons";

type Look = "rail" | "card";

const RAIL_BTN =
  "grid size-14 place-items-center rounded-full border border-line bg-white text-ink shadow-sm transition hover:bg-ground aria-pressed:border-field aria-pressed:bg-field-soft aria-pressed:text-field-dark";
const CARD_BTN =
  "inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-line-strong bg-white px-3 text-[15px] font-bold text-ink transition hover:bg-ground aria-pressed:border-field aria-pressed:bg-field-soft aria-pressed:text-field-dark";

/** Like + save toggles with optimistic UI; guests get a sign-in hint instead of a silent failure. */
export function ReactionButtons({
  listingId,
  likes,
  liked,
  saved,
  signedIn,
  s,
  look = "card",
  countFormat,
}: {
  listingId: string;
  likes: number;
  liked: boolean;
  saved: boolean;
  signedIn: boolean;
  s: ListingStrings;
  look?: Look;
  countFormat?: (n: number) => string;
}) {
  const [state, setState] = useState({ likes, liked, saved });
  const [message, setMessage] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const fmt = countFormat ?? ((n: number) => String(n));

  function toggle(kind: "like" | "save") {
    if (!signedIn) {
      setMessage(s.signInToReact);
      return;
    }
    const prev = state;
    const on = kind === "like" ? !prev.liked : !prev.saved;
    setState(kind === "like" ? { ...prev, liked: on, likes: Math.max(0, prev.likes + (on ? 1 : -1)) } : { ...prev, saved: on });
    setMessage(null);
    startTransition(async () => {
      const r = await setReaction(listingId, kind, on);
      if (!r.ok) {
        setState(prev);
        setMessage(r.code === "auth" ? s.signInToReact : errorText(s, r.code));
      }
    });
  }

  const btn = look === "rail" ? RAIL_BTN : CARD_BTN;
  const like = (
    <button type="button" aria-pressed={state.liked} aria-label={`${state.liked ? s.unlike : s.like} (${state.likes})`} onClick={() => toggle("like")} className={btn}>
      <HeartIcon filled={state.liked} className={state.liked ? "text-danger" : ""} />
      {look === "card" && <span>{fmt(state.likes)}</span>}
    </button>
  );
  const save = (
    <button type="button" aria-pressed={state.saved} aria-label={state.saved ? s.unsave : s.save} onClick={() => toggle("save")} className={btn}>
      <BookmarkIcon filled={state.saved} />
      {look === "card" && <span className="sr-only sm:not-sr-only">{state.saved ? s.saved : s.save}</span>}
    </button>
  );

  const note = message && (
    <p role="status" className="text-sm font-semibold text-ink-2">
      {message}{" "}
      {!signedIn && (
        <Link href={`/giris?next=${encodeURIComponent(`/elan/${listingId}`)}`} className="text-field underline">
          {s.signIn}
        </Link>
      )}
    </p>
  );

  if (look === "rail") {
    return (
      <>
        <div className="flex flex-col items-center gap-1">
          {like}
          <span className="max-w-16 text-center text-[13px] font-bold leading-tight text-ink-2" aria-hidden="true">{fmt(state.likes)}</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          {save}
          <span className="max-w-16 text-center text-[13px] font-bold leading-tight text-ink-2" aria-hidden="true">{state.saved ? s.saved : s.save}</span>
        </div>
        {note && <div className="absolute left-1/2 top-full z-10 mt-2 w-64 -translate-x-1/2 rounded-xl border border-line bg-white p-3 shadow-lg">{note}</div>}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">{like}{save}<ShareButton listingId={listingId} s={s} look="card" /></div>
      {note}
    </div>
  );
}

/** navigator.share where available (phones), otherwise copies the link. */
export function ShareButton({ listingId, title, s, look = "card" }: { listingId: string; title?: string; s: ListingStrings; look?: Look }) {
  const [status, setStatus] = useState<string | null>(null);

  async function share() {
    const url = `${window.location.origin}/elan/${listingId}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ url, title });
        void recordEvent(listingId, "share");
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus(s.linkCopied);
      void recordEvent(listingId, "share");
    } catch {
      setStatus(s.copyFailed);
    }
    window.setTimeout(() => setStatus(null), 3000);
  }

  return (
    <div className={look === "rail" ? "relative flex flex-col items-center gap-1" : "relative flex flex-1"}>
      <button type="button" onClick={share} aria-label={s.share} className={look === "rail" ? RAIL_BTN : CARD_BTN}>
        <ShareIcon />
        {look === "card" && <span className="sr-only sm:not-sr-only">{s.share}</span>}
      </button>
      {look === "rail" && <span className="max-w-16 text-center text-[13px] font-bold leading-tight text-ink-2" aria-hidden="true">{s.share}</span>}
      <span role="status" className={status ? "absolute right-0 top-full z-10 mt-2 whitespace-nowrap rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white" : "sr-only"}>
        {status}
      </span>
    </div>
  );
}
