"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type CSSProperties } from "react";
import { errorText, type ListingStrings } from "@/i18n/listing";
import { networkFail } from "@/lib/network-fail";
import { recordEvent, setReaction } from "./actions";
import { BookmarkIcon, HeartIcon, ShareIcon } from "./Icons";

type Look = "rail" | "card";

/** Like colour: one token for the filled heart, the pressed border and its soft background. */
const LIKE_TOKENS = { "--like": "#E5304F", "--like-soft": "#FDEBEE" } as CSSProperties;
/** Every round action button in the feed rail: 52px circle, 28px icon. */
export const RAIL_ICON = 28;

const RAIL_BTN =
  "grid size-[52px] place-items-center rounded-full border border-line bg-white text-ink shadow-sm transition-colors hover:bg-ground";
const CARD_BTN =
  "inline-flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full border-[1.5px] border-line-strong bg-white px-4 text-base font-bold text-ink transition-colors hover:bg-ground";
/** Pressed looks are kept apart (green for save, the like colour for like) so two pressed colours never compete in the CSS order. */
const SAVE_PRESSED = "aria-pressed:border-field aria-pressed:bg-field-soft aria-pressed:text-field-dark";
const LIKE_PRESSED = "aria-pressed:border-[var(--like)] aria-pressed:bg-[var(--like-soft)] aria-pressed:text-ink";

/** A short scale "pop" on the icon (transform only); skipped when the user prefers reduced motion. */
function pop(el: Element | null) {
  if (!el || typeof el.animate !== "function") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.animate([{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(0.92)" }, { transform: "scale(1)" }], {
    duration: 320,
    easing: "cubic-bezier(.2,.8,.3,1.2)",
  });
}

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
  const likeIcon = useRef<HTMLSpanElement>(null);
  const saveIcon = useRef<HTMLSpanElement>(null);
  const fmt = countFormat ?? ((n: number) => String(n));

  function toggle(kind: "like" | "save") {
    if (!signedIn) {
      setMessage(s.signInToReact);
      return;
    }
    const prev = state;
    const on = kind === "like" ? !prev.liked : !prev.saved;
    if (on) pop(kind === "like" ? likeIcon.current : saveIcon.current);
    setState(kind === "like" ? { ...prev, liked: on, likes: Math.max(0, prev.likes + (on ? 1 : -1)) } : { ...prev, saved: on });
    setMessage(null);
    startTransition(async () => {
      const r = await setReaction(listingId, kind, on).catch(networkFail);
      if (!r.ok) {
        setState(prev);
        setMessage(r.code === "auth" ? s.signInToReact : errorText(s, r.code));
      }
    });
  }

  const btn = look === "rail" ? RAIL_BTN : CARD_BTN;
  // The label stays the same; aria-pressed tells whether it is on.
  const like = (
    <button type="button" aria-pressed={state.liked} aria-label={`${s.like} (${state.likes})`} onClick={() => toggle("like")} className={`${btn} ${LIKE_PRESSED}`} style={LIKE_TOKENS}>
      <span ref={likeIcon} className="grid place-items-center">
        <HeartIcon size={RAIL_ICON} filled={state.liked} className={state.liked ? "text-[var(--like)]" : ""} />
      </span>
      {look === "card" && <span>{fmt(state.likes)}</span>}
    </button>
  );
  const save = (
    <button type="button" aria-pressed={state.saved} aria-label={s.save} onClick={() => toggle("save")} className={`${btn} ${SAVE_PRESSED}`}>
      <span ref={saveIcon} className="grid place-items-center">
        <BookmarkIcon size={RAIL_ICON} filled={state.saved} />
      </span>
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
        {note && <div className="absolute left-1/2 z-10 w-64 max-sm:bottom-full max-sm:mb-2 sm:top-full sm:mt-2 -translate-x-1/2 rounded-xl border border-line bg-white p-3 shadow-lg">{note}</div>}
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
        <ShareIcon size={RAIL_ICON} />
        {look === "card" && <span className="sr-only sm:not-sr-only">{s.share}</span>}
      </button>
      {look === "rail" && <span className="max-w-16 text-center text-[13px] font-bold leading-tight text-ink-2" aria-hidden="true">{s.share}</span>}
      <span role="status" className={status ? `absolute right-0 z-10 ${look === "rail" ? "max-sm:bottom-full max-sm:mb-2 sm:top-full sm:mt-2" : "top-full mt-2"} whitespace-nowrap rounded-lg bg-ink px-3 py-2 text-sm font-semibold text-white` : "sr-only"}>
        {status}
      </span>
    </div>
  );
}
