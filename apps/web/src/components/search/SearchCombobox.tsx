"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { fill, type SearchStrings } from "@/i18n/search";
import { addRecentSearch, clearRecentSearches, removeRecentSearch, useRecentSearches } from "./recent";
import { fetchSuggestions, type SuggestCategory, type SuggestKind, type Suggestion } from "./suggest";
import { useSpeech } from "./useSpeech";

const MIN_CHARS = 2;
const DEBOUNCE_MS = 200;
const MAX_OPTIONS = 8;

type Variant = "header" | "page";

export interface SearchComboboxProps {
  s: SearchStrings;
  lang: "az" | "ru";
  categoryLabels: Record<SuggestCategory, string>;
  defaultValue?: string;
  /** Category kept when the search is submitted from the results page. */
  category?: SuggestCategory | null;
  autoFocus?: boolean;
  variant?: Variant;
}

/** Where a typed query or a chosen suggestion leads. */
export function searchHref(q: string, category?: SuggestCategory | null) {
  const qs = new URLSearchParams();
  if (q.trim()) qs.set("q", q.trim());
  if (category) qs.set("category", category);
  const str = qs.toString();
  return `/axtaris${str ? `?${str}` : ""}`;
}

/**
 * Accessible search combobox (ARIA 1.2 list autocomplete): live suggestions from /api/search/suggest
 * (200 ms debounce, from 2 characters), recent searches kept in this browser, and voice input where supported.
 */
export function SearchCombobox({ s, lang, categoryLabels, defaultValue = "", category = null, autoFocus = false, variant = "header" }: SearchComboboxProps) {
  const router = useRouter();
  const uid = useId();
  const listId = `${uid}-list`;
  const optId = (i: number) => `${uid}-opt-${i}`;
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [results, setResults] = useState<{ q: string; items: Suggestion[] } | null>(null);
  const recent = useRecentSearches();

  const query = value.trim();
  const typing = query.length >= MIN_CHARS;
  const loading = typing && results?.q !== query;

  // Debounced fetch; the previous request is cancelled when the text changes.
  useEffect(() => {
    if (query.length < MIN_CHARS) return;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      fetchSuggestions(query, lang, ctrl.signal)
        .then((r) => setResults({ q: query, items: r.suggestions }))
        .catch(() => {
          /* aborted */
        });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, lang]);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const options = useMemo<Suggestion[]>(() => {
    if (!typing) return recent.map((text) => ({ text, kind: "recent" as const }));
    const lower = query.toLocaleLowerCase();
    const mine = recent.filter((r) => r.toLocaleLowerCase().includes(lower) && r.toLocaleLowerCase() !== lower).slice(0, 3);
    const seen = new Set<string>();
    const out: Suggestion[] = [];
    const push = (x: Suggestion) => {
      const key = `${x.text.toLocaleLowerCase()}|${x.category ?? ""}`;
      if (seen.has(key) || out.length >= MAX_OPTIONS) return;
      seen.add(key);
      out.push(x);
    };
    mine.forEach((text) => push({ text, kind: "recent" }));
    // While a new request runs, keep showing the last answer so the list does not flicker.
    (results?.items ?? []).forEach(push);
    return out;
  }, [typing, recent, query, results]);

  const showList = open && options.length > 0;
  const activeIndex = active < options.length ? active : -1;

  function go(opt: Suggestion | null, typed = query) {
    setOpen(false);
    setActive(-1);
    if (opt?.href) {
      if (typed.length >= MIN_CHARS) addRecentSearch(typed);
      if (variant === "header") setValue("");
      router.push(opt.href);
      return;
    }
    const text = opt ? opt.text : typed;
    if (text) addRecentSearch(text);
    // The header box empties after a search (the results page has its own box with the query);
    // the page box keeps the chosen text.
    if (variant === "header") setValue("");
    else if (opt) setValue(text);
    const cat = opt?.kind === "type" && opt.category ? opt.category : opt ? null : category;
    router.push(searchHref(text, cat));
  }

  // Voice: the recognised words become the query and the search runs straight away.
  const speech = useSpeech(lang, (text) => {
    setValue(text);
    go(null, text);
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    go(showList && activeIndex >= 0 ? options[activeIndex] : null);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!showList) {
        setOpen(true);
        setActive(e.key === "ArrowDown" ? 0 : options.length - 1);
        return;
      }
      const n = options.length;
      const d = e.key === "ArrowDown" ? 1 : -1;
      // -1 is "back in the text field", between the last and the first option.
      setActive((i) => {
        const cur = i < n ? i : -1;
        const next = cur + d;
        return next >= n ? -1 : next < -1 ? n - 1 : next;
      });
    } else if (e.key === "Escape") {
      if (showList) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (value) {
        e.preventDefault();
        setValue("");
      }
    } else if (e.key === "Delete" && e.shiftKey && showList && activeIndex >= 0 && options[activeIndex].kind === "recent") {
      e.preventDefault();
      removeRecentSearch(options[activeIndex].text);
    }
  }

  const big = variant === "page";
  const shell = big
    ? "flex h-16 items-center gap-1 rounded-2xl border-2 border-line-strong bg-white pl-4 pr-2 focus-within:border-field"
    : "flex h-12 items-center gap-1 rounded-full border border-line bg-ground pl-4 pr-1.5 focus-within:border-field focus-within:bg-white";
  const iconBtn = big
    ? "grid size-12 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-ground"
    : "grid size-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-line/60";
  const status =
    speech.status === "listening" ? s.listening : speech.status === "denied" ? s.micDenied : speech.status === "error" ? s.micError : null;

  return (
    <div
      ref={rootRef}
      className={`relative ${big ? "w-full" : "min-w-0 flex-1"}`}
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
          setActive(-1);
        }
      }}
    >
      <form role="search" action="/axtaris" method="get" onSubmit={onSubmit} className={shell}>
        <SearchGlyph size={big ? 26 : 20} className="shrink-0 text-muted" />
        <input
          ref={inputRef}
          name="q"
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={100}
          role="combobox"
          aria-label={s.label}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={showList && activeIndex >= 0 ? optId(activeIndex) : undefined}
          aria-describedby={`${uid}-hint`}
          placeholder={s.placeholder}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={`h-full min-w-0 flex-1 bg-transparent px-2 outline-none placeholder:text-muted ${big ? "text-lg font-semibold" : "text-base"}`}
        />
        {category && <input type="hidden" name="category" value={category} />}
        {value && (
          <button
            type="button"
            aria-label={s.clear}
            onClick={() => {
              setValue("");
              setOpen(true);
              inputRef.current?.focus();
            }}
            className={iconBtn}
          >
            <CloseGlyph size={big ? 24 : 20} />
          </button>
        )}
        {speech.supported && (
          <button
            type="button"
            aria-label={speech.status === "listening" ? s.micStop : s.micStart}
            aria-pressed={speech.status === "listening"}
            onClick={() => (speech.status === "listening" ? speech.stop() : speech.start())}
            className={`${iconBtn} ${speech.status === "listening" ? "bg-danger text-white hover:bg-danger" : ""}`}
          >
            <MicGlyph size={big ? 26 : 20} />
          </button>
        )}
        <button
          type="submit"
          className={big ? "h-12 shrink-0 rounded-xl bg-field px-5 text-lg font-bold text-white hover:bg-field-dark" : "h-9 shrink-0 rounded-full bg-ink px-4 text-sm font-bold text-white"}
        >
          {s.submit}
        </button>
      </form>

      <p id={`${uid}-hint`} className="sr-only">{s.listHint}</p>
      <p aria-live="polite" className={status ? `mt-2 px-2 font-semibold ${speech.status === "listening" ? "text-field" : "text-danger"} ${big ? "text-base" : "absolute left-0 top-full z-40 rounded-xl border border-line bg-white p-2 text-sm shadow-lg"}` : "sr-only"}>
        {status ?? (showList ? fill(s.resultsAvailable, { n: options.length }) : "")}
      </p>

      <div
        className={showList ? `absolute inset-x-0 top-full z-40 mt-2 max-h-[min(70vh,520px)] overflow-y-auto rounded-2xl border border-line bg-white py-2 shadow-xl` : "hidden"}
      >
        {!typing && recent.length > 0 && (
          <div className="flex items-center justify-between px-4 pb-1 pt-1">
            <span className="text-sm font-bold uppercase tracking-wide text-muted">{s.recentTitle}</span>
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => clearRecentSearches()}
              className="min-h-10 rounded-lg px-3 text-sm font-bold text-field hover:bg-field-soft"
            >
              {s.clearRecent}
            </button>
          </div>
        )}
        <ul id={listId} role="listbox" aria-label={typing ? s.suggestions : s.recentTitle} aria-busy={loading || undefined}>
          {options.map((opt, i) => {
            const selected = i === activeIndex;
            return (
              <li key={`${opt.kind}-${opt.text}-${opt.category ?? ""}-${i}`} role="presentation" className={`flex items-center ${selected ? "bg-field-soft" : "hover:bg-ground"}`}>
                <div
                  id={optId(i)}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => {
                    if (active !== i) setActive(i);
                  }}
                  onClick={() => go(opt)}
                  className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-4 py-2"
                >
                  <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full ${opt.kind === "popular" ? "bg-wheat/30 text-ink" : opt.kind === "recent" ? "bg-ground text-muted" : "bg-field-soft text-field-dark"}`}>
                    <KindGlyph kind={opt.kind} />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className={`truncate ${big ? "text-lg" : "text-base"} font-normal text-ink`}>
                      <Highlight text={opt.text} q={typing ? query : ""} lang={lang} />
                    </span>
                    <span className="truncate text-[13px] text-muted">
                      {kindLabel(s, opt.kind)}
                      {opt.category && ` · ${fill(s.inCategory, { category: categoryLabels[opt.category] })}`}
                    </span>
                  </span>
                </div>
                {opt.kind === "recent" && (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={fill(s.removeRecent, { q: opt.text })}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => removeRecentSearch(opt.text)}
                    className="mr-2 grid size-12 shrink-0 place-items-center rounded-full text-muted hover:bg-line/60 hover:text-ink"
                  >
                    <CloseGlyph size={20} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function kindLabel(s: SearchStrings, kind: SuggestKind) {
  return { listing: s.kindListing, type: s.kindType, popular: s.kindPopular, recent: s.kindRecent }[kind];
}

/** The typed part is bold; matching ignores case (Azerbaijani/Russian rules). */
function Highlight({ text, q, lang }: { text: string; q: string; lang: "az" | "ru" }): ReactNode {
  if (!q) return text;
  const locale = lang === "ru" ? "ru" : "az";
  const hay = text.toLocaleLowerCase(locale);
  const needle = q.toLocaleLowerCase(locale);
  const at = hay.indexOf(needle);
  // Lower-casing can change the length of some letters; then the positions would not match the original.
  if (at < 0 || hay.length !== text.length) return text;
  return (
    <>
      {text.slice(0, at)}
      <strong className="font-extrabold">{text.slice(at, at + needle.length)}</strong>
      {text.slice(at + needle.length)}
    </>
  );
}

type G = { size?: number; className?: string };
function Svg({ size = 20, className, children }: G & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {children}
    </svg>
  );
}
export const SearchGlyph = (p: G) => <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>;
const CloseGlyph = (p: G) => <Svg {...p}><path d="M18 6 6 18M6 6l12 12" /></Svg>;
const MicGlyph = (p: G) => <Svg {...p}><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8" /></Svg>;
const ClockGlyph = (p: G) => <Svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>;
const TagGlyph = (p: G) => <Svg {...p}><path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z" /><circle cx="7.5" cy="7.5" r="1.5" /></Svg>;
const GridGlyph = (p: G) => <Svg {...p}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></Svg>;
const TrendGlyph = (p: G) => <Svg {...p}><path d="m22 7-8.5 8.5-5-5L2 17" /><path d="M16 7h6v6" /></Svg>;

function KindGlyph({ kind }: { kind: SuggestKind }) {
  if (kind === "recent") return <ClockGlyph size={18} />;
  if (kind === "type") return <GridGlyph size={18} />;
  if (kind === "popular") return <TrendGlyph size={18} />;
  return <TagGlyph size={18} />;
}
