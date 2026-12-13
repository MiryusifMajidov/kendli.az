"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { VerifiedMark } from "@/components/ui/Badge";
import { errorText, fmt, type ListingStrings } from "@/i18n/listing";
import { loadFeedExtras, loadFeedPage, recordView, revealContact, translateListing, type FeedExtras } from "./actions";
import { CATEGORY_FALLBACK_PHOTO, countText, priceText, quantityText, unitPriceText } from "./format";
import { ChevronDown, ChevronUp, CommentIcon, EyeIcon, LanguagesIcon, PhoneIcon, PinIcon } from "./Icons";
import { RAIL_ICON, ReactionButtons, ShareButton } from "./Reactions";
import type { SearchItem } from "./types";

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

  // Fetch the next page a few cards before the end.
  useEffect(() => {
    if (!hasMore || loadingPage.current || index < items.length - 3) return;
    loadingPage.current = true;
    void loadFeedPage(category, page + 1)
      .catch(() => null)
      .then((r) => {
        loadingPage.current = false;
        if (!r) return setHasMore(false);
        setItems((list) => {
          const seen = new Set(list.map((x) => x.id));
          return [...list, ...r.items.filter((x) => !seen.has(x.id))];
        });
        setHasMore(r.items.length === PAGE_LIMIT && (page + 1) * PAGE_LIMIT < r.total && page + 1 < 50);
        setPage((p) => p + 1);
      });
  }, [index, items.length, hasMore, category, page]);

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

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start sm:justify-center">
      <p className="sr-only" aria-live="polite">{fmt(s.feedPosition, { n: index + 1, total: Math.max(total, items.length) })}: {current.title}</p>
      <FeedCard key={current.id} item={current} extras={x} s={s} lang={lang} />

      {/* Action rail: horizontal under the card on phones, vertical beside it on wider screens */}
      <div className="flex w-full max-w-[480px] flex-col items-stretch gap-3 sm:sticky sm:top-[160px] sm:w-auto sm:items-center">
        <div className="relative flex w-full flex-row flex-wrap justify-between gap-2 sm:w-auto sm:flex-col sm:justify-start sm:gap-3">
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
          <CallButton key={`${current.id}-c`} listingId={current.id} s={s} />
        </div>
        <div className="flex flex-row justify-center gap-3 sm:mt-4 sm:flex-col">
          <button type="button" onClick={() => move(-1)} disabled={index === 0} aria-label={s.previous} className={navBtn}>
            <ChevronUp size={RAIL_ICON} />
          </button>
          <button type="button" onClick={() => move(1)} disabled={index >= items.length - 1} aria-label={s.next} className={navBtn}>
            <ChevronDown size={RAIL_ICON} />
          </button>
        </div>
        <p className="hidden max-w-[7rem] text-center text-[13px] text-muted sm:block">{s.feedKeyboardHint}</p>
        {atEnd && <p className="w-full text-center text-[15px] text-muted sm:max-w-[7rem]">{s.feedEnd}</p>}
      </div>
    </div>
  );
}

function FeedCard({ item, extras, s, lang }: { item: SearchItem; extras?: FeedExtras; s: ListingStrings; lang: "az" | "ru" }) {
  const [translated, setTranslated] = useState<string | null>(null);
  const [showing, setShowing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const perUnit = unitPriceText(s, item);
  const area = item.category === "land" ? quantityText(s, item.quantity, item.unit, lang) : null;
  const categoryLabel = { land: s.land, machinery: s.machinery, market: s.market, service: s.service }[item.category];
  const typeName = extras?.typeName ? extras.typeName[lang] : null;
  const seller = extras?.seller;
  const sellerName = seller ? seller.name || s.seller : null;
  const photo = extras?.photo960 || item.photoUrl || CATEGORY_FALLBACK_PHOTO[item.category];
  const target: "az" | "ru" = extras?.lang && extras.lang !== lang ? lang : lang === "az" ? "ru" : "az";

  function translate() {
    setError(null);
    if (showing) return setShowing(false);
    if (translated) return setShowing(true);
    startTransition(async () => {
      const r = await translateListing(item.id, target);
      if (r.ok) {
        setTranslated(r.title || r.text);
        setShowing(true);
      } else setError(errorText(s, r.code));
    });
  }

  return (
    <article aria-label={item.title} className="w-full max-w-[480px] overflow-hidden rounded-[28px] border border-line bg-white shadow-sm">
      <div className="relative isolate aspect-[4/5] max-h-[62vh] w-full overflow-hidden bg-ink sm:max-h-[58vh]">
        {/* The whole photo, centred over a blurred, darkened, enlarged copy of itself: nothing cropped, no bars. */}
        <img src={photo} alt="" aria-hidden="true" className="absolute inset-0 -z-10 size-full scale-125 object-cover" style={{ filter: "blur(24px) brightness(.55)", WebkitFilter: "blur(24px) brightness(.55)" }} />
        <img src={photo} alt="" className="relative size-full object-contain" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {item.isVip && <span className="inline-flex h-7 items-center rounded-lg bg-wheat px-2.5 text-xs font-extrabold uppercase tracking-wide text-ink">{s.vip}</span>}
          <span className="inline-flex h-7 items-center rounded-lg bg-white/95 px-2.5 text-[13px] font-bold text-ink">{categoryLabel}</span>
          {typeName && <span className="inline-flex h-7 items-center rounded-lg bg-white/95 px-2.5 text-[13px] font-semibold text-ink-2">{typeName}</span>}
          {item.dealType === "rent" && <span className="inline-flex h-7 items-center rounded-lg bg-field px-2.5 text-[13px] font-bold text-white">{s.rent}</span>}
        </div>
      </div>
      <div className="flex flex-col gap-3 p-5">
        <div className="flex min-h-7 items-center gap-2">
          {seller ? (
            <Link href={`/satici/${seller.id}`} className="inline-flex min-h-11 items-center gap-2 font-bold hover:underline">
              <span aria-hidden="true" className="grid size-8 place-items-center overflow-hidden rounded-full bg-[#e9dec7] text-sm font-extrabold text-ink-2">
                {seller.avatarUrl ? <img src={seller.avatarUrl} alt="" className="size-full object-cover" /> : sellerName!.charAt(0).toUpperCase()}
              </span>
              {sellerName}
              {seller.verifiedLevel >= 2 && <VerifiedMark label={s.verifiedSeller} />}
            </Link>
          ) : (
            <span className="h-7 w-40 animate-pulse rounded-lg bg-line" />
          )}
        </div>
        <h2 className="line-clamp-2 min-h-[2.6em] break-words text-xl font-extrabold leading-tight">{showing && translated ? translated : item.title}</h2>
        <div>
          <p className="text-3xl font-extrabold tracking-tight">{priceText(s, item.priceTotalQ)}</p>
          {perUnit && <p className="text-base font-bold text-field">{perUnit}</p>}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
          {item.village && <span className="inline-flex items-center gap-1"><PinIcon size={16} />{item.village}</span>}
          {area && <span>{area}</span>}
          <span className="inline-flex items-center gap-1"><EyeIcon size={16} />{countText(item.viewsCount, lang)} {s.views}</span>
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href={`/elan/${item.id}`} className="inline-flex h-12 flex-1 items-center justify-center rounded-2xl bg-field px-5 font-bold text-white hover:bg-field-dark">
            {s.moreDetails}
          </Link>
          <button type="button" onClick={translate} disabled={pending || !extras} aria-pressed={showing} className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-line-strong bg-white px-4 font-bold hover:bg-ground disabled:opacity-60">
            <LanguagesIcon size={20} />
            {pending ? s.translating : showing ? s.showOriginal : s.translate}
          </button>
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      </div>
    </article>
  );
}

/** Reveals the seller's number on tap and opens the dialer; "Tezliklə" when the API has no phone reveal yet. */
function CallButton({ listingId, s }: { listingId: string; s: ListingStrings }) {
  const [phone, setPhone] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [pending, startTransition] = useTransition();

  function call() {
    setNote(null);
    startTransition(async () => {
      const r = await revealContact(listingId, "phone");
      if (r.ok) {
        setPhone(r.phone);
        window.location.href = `tel:${r.phone}`;
      } else if (r.code === "unavailable") setUnavailable(true);
      else setNote(errorText(s, r.code));
    });
  }

  const cls = "grid size-[52px] place-items-center rounded-full bg-field text-white shadow-sm hover:bg-field-dark disabled:bg-line-strong disabled:text-muted";
  return (
    <div className="relative flex flex-col items-center gap-1">
      {phone ? (
        <a href={`tel:${phone}`} aria-label={`${s.call}: ${phone}`} className={cls}><PhoneIcon size={RAIL_ICON} /></a>
      ) : (
        <button type="button" onClick={call} disabled={pending || unavailable} aria-label={unavailable ? `${s.call} — ${s.soon}` : s.call} className={cls}>
          <PhoneIcon size={RAIL_ICON} />
        </button>
      )}
      <span className="max-w-16 text-center text-[13px] font-bold leading-tight text-ink-2" aria-hidden="true">{unavailable ? s.soon : s.call}</span>
      {note && <p role="alert" className="absolute right-0 top-full z-10 mt-2 w-56 rounded-xl border border-line bg-white p-3 text-sm font-semibold text-danger shadow-lg">{note}</p>}
    </div>
  );
}
