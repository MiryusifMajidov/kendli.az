"use client";

import Link from "next/link";
import { useActionState, useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { priceLabels } from "@sifte/shared";
import { VerifiedMark } from "@/components/ui/Badge";
import { errorText, fmt, type ListingStrings } from "@/i18n/listing";
import { networkFail, networkFailUnlessRedirect } from "@/lib/network-fail";
import { loadFeedExtras, loadFeedPage, recordView, revealContact, startConversation, translateListing, type FeedExtras } from "./actions";
import { CATEGORY_FALLBACK_PHOTO, countText, quantityText } from "./format";
import { ChevronDown, ChevronUp, CommentIcon, EyeIcon, LanguagesIcon, MessageIcon, PhoneIcon, PinIcon } from "./Icons";
import { RAIL_ICON, ReactionButtons, ShareButton } from "./Reactions";
import type { Result, SearchItem } from "./types";

const PAGE_LIMIT = 20;

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** One listing at a time, moved with the ↑/↓ buttons or keys. Views are counted only when a card is shown. */
export function Feed({
  initialItems,
  total,
  category,
  signedIn,
  s,
  lang,
}: {
  initialItems: SearchItem[];
  total: number;
  category: string | null;
  signedIn: boolean;
  s: ListingStrings;
  lang: "az" | "ru";
}) {
  const [items, setItems] = useState(initialItems);
  const [index, setIndex] = useState(0);
  const [extras, setExtras] = useState<Record<string, FeedExtras>>({});
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialItems.length < total);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const viewed = useRef(new Set<string>());
  const loadingPage = useRef(false);
  const requested = useRef(new Set<string>());

  const current = items[index];
  const atEnd = index >= items.length - 1 && !hasMore;

  const move = useCallback(
    (d: number) => {
      setIndex((i) => Math.min(Math.max(0, i + d), Math.max(0, items.length - 1)));
    },
    [items.length],
  );

  // Count the view and load the seller/counters of the card that is on screen.
  useEffect(() => {
    if (!current) return;
    const id = current.id;
    if (!viewed.current.has(id)) {
      viewed.current.add(id);
      void recordView(id);
    }
    if (!requested.current.has(id)) {
      requested.current.add(id);
      // A failed request still resolves, so the card never stays in its loading state.
      void loadFeedExtras(id)
        .catch((): FeedExtras => ({ engagement: null, seller: null, lang: null, typeName: null, photo960: null }))
        .then((x) => setExtras((m) => ({ ...m, [id]: x })));
    }
  }, [current]);

  // Fetch the next page a few cards before the end. After a failure, moving to another card or the retry button tries again.
  useEffect(() => {
    if (!hasMore || loadingPage.current || index < items.length - 3) return;
    loadingPage.current = true;
    void loadFeedPage(category, page + 1)
      .catch(() => null)
      .then((r) => {
        loadingPage.current = false;
        setLoadFailed(!r);
        if (!r) return;
        setItems((list) => {
          const seen = new Set(list.map((x) => x.id));
          return [...list, ...r.items.filter((x) => !seen.has(x.id))];
        });
        setHasMore(r.items.length === PAGE_LIMIT && (page + 1) * PAGE_LIMIT < r.total && page + 1 < 50);
        setPage((p) => p + 1);
      });
  }, [index, items.length, hasMore, category, page, attempt]);

  function retryPage() {
    setLoadFailed(false);
    setAttempt((n) => n + 1);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  if (!current) {
    return <p className="rounded-3xl border border-line bg-white p-8 text-center text-lg text-muted">{s.feedEmpty}</p>;
  }

  const x = extras[current.id];
  const navBtn = "grid size-[52px] place-items-center rounded-full border border-line bg-white text-ink shadow-sm hover:bg-ground disabled:opacity-40 disabled:hover:bg-white";

  // The feed exactly fills the screen below the sticky header (129px) and the page padding (2 × 24px):
  // 177px in all. Below lg the category chips (48px + 24px gap) sit above the feed as well.
  // A floor keeps tiny screens usable (the page scrolls a little there); a ceiling keeps the card
  // from turning into a thin strip on very tall monitors. The floor also grows with the site's text size (rem).
  return (
    <div className="flex h-[max(520px,32.5rem,calc(100dvh_-_249px))] flex-col items-center gap-3 sm:h-[clamp(max(480px,30rem),calc(100dvh_-_249px),920px)] sm:flex-row sm:items-stretch sm:justify-center sm:gap-4 lg:h-[clamp(max(480px,30rem),calc(100dvh_-_177px),920px)]">
      <p className="sr-only" aria-live="polite">{fmt(s.feedPosition, { n: index + 1, total: Math.max(total, items.length) })}: {current.title}</p>
      {/* No key: the card stays mounted, so the arrows inside it keep keyboard and screen reader focus. */}
      <FeedCard
        item={current}
        extras={x}
        s={s}
        lang={lang}
        endNote={atEnd ? s.feedEnd : null}
        retryNote={
          index >= items.length - 1 && hasMore && loadFailed ? (
            <div role="alert" className="absolute bottom-3 left-3 max-w-[60%]">
              <button type="button" onClick={retryPage} className="min-h-11 rounded-xl bg-white/95 px-3 py-1.5 text-left text-[14px] font-semibold text-ink-2 hover:bg-white">
                {s.feedLoadFailed} <span className="font-bold text-field underline">{s.retry}</span>
              </button>
            </div>
          ) : null
        }
        // On phones the prev/next buttons float over the photo so the card, the rail and the arrows all fit.
        phoneNav={
          <div className="absolute bottom-3 right-3 flex flex-col gap-2 sm:hidden">
            <button type="button" onClick={() => move(-1)} disabled={index === 0} aria-label={s.previous} className={navBtn}>
              <ChevronUp size={RAIL_ICON} />
            </button>
            <button type="button" onClick={() => move(1)} disabled={index >= items.length - 1} aria-label={s.next} className={navBtn}>
              <ChevronDown size={RAIL_ICON} />
            </button>
          </div>
        }
      />

      {/* Action rail: one row under the card on phones, a column beside it (arrows at the bottom) on wider screens */}
      <div className="flex w-full max-w-[480px] shrink-0 flex-col items-stretch sm:w-auto sm:items-center">
        <div className="relative flex w-full flex-row justify-between gap-2 sm:w-auto sm:flex-col sm:justify-start sm:gap-3 sm:[@media(max-height:820px)]:gap-2">
          {x?.engagement ? (
            <ReactionButtons
              key={`${current.id}-r`}
              listingId={current.id}
              likes={x.engagement.likes}
              liked={x.engagement.likedByMe}
              saved={x.engagement.savedByMe}
              signedIn={signedIn}
              s={s}
              look="rail"
              countFormat={(n) => countText(n, lang)}
            />
          ) : (
            <>
              <span className="size-[52px] animate-pulse rounded-full bg-line" />
              <span className="size-[52px] animate-pulse rounded-full bg-line" />
            </>
          )}
          <div className="flex flex-col items-center gap-1">
            <Link href={`/elan/${current.id}#serhler`} aria-label={`${s.comments} (${x?.engagement?.comments ?? 0})`} className="grid size-[52px] place-items-center rounded-full border border-line bg-white text-ink shadow-sm hover:bg-ground">
              <CommentIcon size={RAIL_ICON} />
            </Link>
            <span className="max-w-16 text-center text-[13px] font-bold leading-tight text-ink-2" aria-hidden="true">{countText(x?.engagement?.comments ?? 0, lang)}</span>
          </div>
          <ShareButton listingId={current.id} title={current.title} s={s} look="rail" />
          {!x ? (
            <span className="size-[52px] animate-pulse rounded-full bg-line" />
          ) : x.seller?.hasPhone ? (
            <CallButton key={`${current.id}-c`} listingId={current.id} s={s} />
          ) : (
            <ChatButton key={`${current.id}-m`} listingId={current.id} s={s} />
          )}
        </div>
        <div className="mt-auto hidden flex-col items-center gap-2 pt-3 sm:flex">
          <p className="hidden max-w-[7rem] text-center text-[13px] text-muted [@media(min-height:900px)]:block">{s.feedKeyboardHint}</p>
          <button type="button" onClick={() => move(-1)} disabled={index === 0} aria-label={s.previous} className={navBtn}>
            <ChevronUp size={RAIL_ICON} />
          </button>
          <button type="button" onClick={() => move(1)} disabled={index >= items.length - 1} aria-label={s.next} className={navBtn}>
            <ChevronDown size={RAIL_ICON} />
          </button>
        </div>
      </div>
    </div>
  );
}

function FeedCard({
  item,
  extras,
  s,
  lang,
  endNote,
  retryNote,
  phoneNav,
}: {
  item: SearchItem;
  extras?: FeedExtras;
  s: ListingStrings;
  lang: "az" | "ru";
  endNote: string | null;
  retryNote: ReactNode;
  phoneNav: ReactNode;
}) {
  // Kept with the listing's id: the card is reused for the next listing, where an old or late translation must not show.
  const [translation, setTranslation] = useState<{ id: string; title: string | null; showing: boolean; pending: boolean; error: string | null } | null>(null);
  const own = translation?.id === item.id ? translation : null;
  const translated = own?.title ?? null;
  const showing = own?.showing ?? false;
  const pending = own?.pending ?? false;
  const error = own?.error ?? null;
  const { main, perUnit } = priceLabels(item, lang);
  const area = item.category === "land" ? quantityText(s, item.quantity, item.unit, lang) : null;
  const categoryLabel = { land: s.land, machinery: s.machinery, market: s.market, service: s.service }[item.category];
  const typeName = extras?.typeName ? extras.typeName[lang] : null;
  const seller = extras?.seller;
  const sellerName = seller ? seller.name || s.seller : null;
  const photo = extras?.photo960 || item.photoUrl || CATEGORY_FALLBACK_PHOTO[item.category];
  const target: "az" | "ru" = extras?.lang && extras.lang !== lang ? lang : lang === "az" ? "ru" : "az";

  async function translate() {
    const id = item.id;
    if (translated) return setTranslation({ id, title: translated, showing: !showing, pending: false, error: null });
    setTranslation({ id, title: null, showing: false, pending: true, error: null });
    const r = await translateListing(id, target).catch(networkFail);
    const done = r.ok
      ? { id, title: r.title || r.text, showing: true, pending: false, error: null }
      : { id, title: null, showing: false, pending: false, error: errorText(s, r.code) };
    // Ignored when the visitor has moved on to another listing and started a translation there.
    setTranslation((cur) => (cur?.id === id ? done : cur));
  }

  return (
    // Fills the height the feed gives it: the photo takes what the info block leaves, the info block never shrinks.
    <article aria-label={item.title} className="flex min-h-0 w-full max-w-[480px] flex-1 flex-col overflow-hidden rounded-[28px] border border-line bg-white shadow-sm">
      <div className="relative isolate min-h-[120px] w-full flex-1 overflow-hidden bg-ink">
        {/* The whole photo, centred over a blurred, darkened, enlarged copy of itself: nothing cropped, no bars. */}
        <img key={`${item.id}-bg`} src={photo} alt="" aria-hidden="true" className="absolute inset-0 -z-10 size-full scale-125 object-cover" style={{ filter: "blur(24px) brightness(.55)", WebkitFilter: "blur(24px) brightness(.55)" }} />
        <img key={item.id} src={photo} alt="" className="relative size-full object-contain" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {item.isVip && <span className="inline-flex h-7 items-center rounded-lg bg-wheat px-2.5 text-xs font-extrabold uppercase tracking-wide text-ink">{s.vip}</span>}
          <span className="inline-flex h-7 items-center rounded-lg bg-white/95 px-2.5 text-[13px] font-bold text-ink">{categoryLabel}</span>
          {typeName && <span className="inline-flex h-7 items-center rounded-lg bg-white/95 px-2.5 text-[13px] font-semibold text-ink-2">{typeName}</span>}
          {item.dealType === "rent" && <span className="inline-flex h-7 items-center rounded-lg bg-field px-2.5 text-[13px] font-bold text-white">{s.rent}</span>}
        </div>
        {endNote && <p className="absolute bottom-3 left-3 max-w-[60%] rounded-xl bg-white/95 px-3 py-1.5 text-[14px] font-semibold text-ink-2">{endNote}</p>}
        {retryNote}
        {phoneNav}
      </div>
      <div className="flex shrink-0 flex-col gap-2 p-4 sm:gap-2.5 sm:p-5">
        <div className="flex min-h-7 items-center gap-2">
          {seller ? (
            <Link href={`/satici/${seller.id}`} className="inline-flex min-h-11 items-center gap-2 font-bold hover:underline">
              <span aria-hidden="true" className="grid size-8 place-items-center overflow-hidden rounded-full bg-[#dce8dc] text-sm font-extrabold text-ink-2">
                {seller.avatarUrl ? <img src={seller.avatarUrl} alt="" className="size-full object-cover" /> : sellerName!.charAt(0).toUpperCase()}
              </span>
              {sellerName}
              {seller.verifiedLevel >= 2 && <VerifiedMark label={s.verifiedSeller} />}
            </Link>
          ) : (
            <span className="h-7 w-40 animate-pulse rounded-lg bg-line" />
          )}
        </div>
        <h2 className="line-clamp-2 min-h-[2.5em] break-words text-lg font-extrabold leading-tight sm:text-xl">{showing && translated ? translated : item.title}</h2>
        <div>
          <p className="text-2xl font-extrabold tracking-tight sm:text-3xl">{main ?? s.negotiable}</p>
          {perUnit && <p className="text-base font-bold text-field">{perUnit}</p>}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
          {item.village && <span className="inline-flex items-center gap-1"><PinIcon size={16} />{item.village}</span>}
          {area && <span>{area}</span>}
          <span className="inline-flex items-center gap-1"><EyeIcon size={16} />{countText(item.viewsCount, lang)} {s.views}</span>
        </p>
        <div className="flex gap-2">
          <Link href={`/elan/${item.id}`} className="inline-flex h-12 min-w-0 flex-1 items-center justify-center rounded-2xl bg-field px-4 text-center font-bold leading-tight text-white hover:bg-field-dark">
            {s.moreDetails}
          </Link>
          <button type="button" onClick={translate} disabled={pending || !extras} aria-pressed={showing} className="inline-flex h-12 min-w-0 shrink items-center justify-center gap-2 rounded-2xl border-[1.5px] border-line-strong bg-white px-3 text-center font-bold leading-tight hover:bg-ground disabled:opacity-60 sm:px-4">
            <LanguagesIcon size={20} />
            {pending ? s.translating : showing ? s.showOriginal : s.translate}
          </button>
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      </div>
    </article>
  );
}

const RAIL_MAIN = "grid size-[52px] place-items-center rounded-full bg-field text-white shadow-sm hover:bg-field-dark disabled:bg-line-strong disabled:text-muted";
const RAIL_NOTE = "absolute right-0 z-10 w-56 max-sm:bottom-full max-sm:mb-2 sm:top-full sm:mt-2 rounded-xl border border-line bg-white p-3 text-sm font-semibold text-danger shadow-lg";

/** Opens a chat with the seller: the main action when there is no number to call. */
function ChatButton({ listingId, note, s }: { listingId: string; note?: string; s: ListingStrings }) {
  const [state, action, pending] = useActionState<Result | null, FormData>(() => startConversation(listingId).catch(networkFailUnlessRedirect), null);
  const message = state && !state.ok ? errorText(s, state.code) : note;
  return (
    <form action={action} className="relative flex flex-col items-center gap-1">
      <button type="submit" disabled={pending} aria-label={s.writeMessage} aria-busy={pending || undefined} className={RAIL_MAIN}>
        <MessageIcon size={RAIL_ICON} />
      </button>
      <span className="max-w-16 text-center text-[13px] font-bold leading-tight text-ink-2" aria-hidden="true">{s.writeMessage}</span>
      {message && <p role="alert" className={RAIL_NOTE}>{message}</p>}
    </form>
  );
}

/** Reveals the seller's number on tap and opens the dialer; "Tezliklə" when the API has no phone reveal yet. */
function CallButton({ listingId, s }: { listingId: string; s: ListingStrings }) {
  const [phone, setPhone] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [noPhone, setNoPhone] = useState(false);
  const [pending, startTransition] = useTransition();

  function call() {
    setNote(null);
    startTransition(async () => {
      const r = await revealContact(listingId, "phone").catch(networkFail);
      if (r.ok) {
        setPhone(r.phone);
        window.location.href = `tel:${r.phone}`;
      } else if (r.code === "unavailable") setUnavailable(true);
      else if (r.code === "no_phone") setNoPhone(true);
      else setNote(errorText(s, r.code));
    });
  }

  if (noPhone) return <ChatButton listingId={listingId} note={errorText(s, "no_phone")} s={s} />;

  return (
    <div className="relative flex flex-col items-center gap-1">
      {phone ? (
        <a href={`tel:${phone}`} aria-label={`${s.call}: ${phone}`} className={RAIL_MAIN}><PhoneIcon size={RAIL_ICON} /></a>
      ) : (
        <button type="button" onClick={call} disabled={pending || unavailable} aria-label={unavailable ? `${s.call} — ${s.soon}` : s.call} className={RAIL_MAIN}>
          <PhoneIcon size={RAIL_ICON} />
        </button>
      )}
      <span className="max-w-16 text-center text-[13px] font-bold leading-tight text-ink-2" aria-hidden="true">{unavailable ? s.soon : s.call}</span>
      {note && <p role="alert" className={RAIL_NOTE}>{note}</p>}
    </div>
  );
}
