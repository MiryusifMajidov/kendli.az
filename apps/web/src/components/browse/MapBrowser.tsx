"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatAzn } from "@kendli/shared";
import { Map, type MapMarker } from "@/components/map";
import { unitPriceLabel } from "@/components/ListingCard";
import { buttonClass } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { fill, type BrowseStrings } from "@/i18n/browse";
import { ListIcon } from "./parts";
import type { Category } from "./params";

interface MapPoint {
  id: string;
  title: string;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  unit: string | null;
  lat: number;
  lng: number;
}

type Status = "idle" | "loading" | "ok" | "error" | "outside";

/** The API serves points inside Azerbaijan only (incl. Nakhchivan) and caps a response at 500. */
const AZ = { minLng: 44, minLat: 38, maxLng: 51, maxLat: 42 };
const POINT_LIMIT = 500;
const LIST_LIMIT = 60;
const DEBOUNCE_MS = 400;
const PIN_HASH = /^#pin-([0-9a-f-]{36})$/i;

function clampBbox([w, s, e, n]: [number, number, number, number]): string | null {
  const minLng = Math.max(w, AZ.minLng);
  const minLat = Math.max(s, AZ.minLat);
  const maxLng = Math.min(e, AZ.maxLng);
  const maxLat = Math.min(n, AZ.maxLat);
  if (minLng >= maxLng || minLat >= maxLat) return null;
  return [minLng, minLat, maxLng, maxLat].map((v) => v.toFixed(5)).join(",");
}

/**
 * Full-height map with price pins. Pins reload 400 ms after the map stops moving. A pin click sets
 * #pin-<id> in the URL (the shared Map follows marker hrefs), which selects it here without a page load;
 * the browser's back button therefore steps back through the pins the user looked at.
 */
export function MapBrowser({ s, category, listHref, negotiable }: { s: BrowseStrings; category?: Category; listHref: string; negotiable: string }) {
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [selected, setSelected] = useState<MapPoint | null>(null);
  const pointsRef = useRef<MapPoint[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef<AbortController | null>(null);

  const load = useCallback(
    (bbox: string) => {
      inflight.current?.abort();
      const ctrl = new AbortController();
      inflight.current = ctrl;
      setStatus("loading");
      const qs = new URLSearchParams({ bbox });
      if (category) qs.set("category", category);
      api<MapPoint[]>(`/listings/map?${qs}`, { signal: ctrl.signal })
        .then((rows) => {
          pointsRef.current = rows;
          setPoints(rows);
          setStatus("ok");
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setStatus("error");
        });
    },
    [category],
  );

  const onBoundsChange = useCallback(
    (raw: [number, number, number, number]) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const bbox = clampBbox(raw);
        if (!bbox) {
          inflight.current?.abort();
          pointsRef.current = [];
          setPoints([]);
          setStatus("outside");
          return;
        }
        load(bbox);
      }, DEBOUNCE_MS);
    },
    [load],
  );

  useEffect(() => {
    const onHash = () => {
      const m = PIN_HASH.exec(window.location.hash);
      setSelected(m ? pointsRef.current.find((p) => p.id === m[1]) ?? null : null);
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
      if (timer.current) clearTimeout(timer.current);
      inflight.current?.abort();
    };
  }, []);

  const priceText = useCallback((p: MapPoint) => (p.priceTotalQ != null ? formatAzn(p.priceTotalQ) : negotiable), [negotiable]);
  const markers = useMemo<MapMarker[]>(
    () => points.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, label: priceText(p), href: `#pin-${p.id}` })),
    [points, priceText],
  );

  const closeCard = () => {
    setSelected(null);
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  };

  const statusText =
    status === "error" ? s.errNetwork
    : status === "outside" ? s.mapOutside
    : status === "ok" && points.length === 0 ? s.mapEmpty
    : status === "ok" && points.length >= POINT_LIMIT ? s.mapTooMany
    : status === "ok" ? fill(s.mapCount, { n: points.length })
    : status === "loading" ? s.loading
    : s.mapHint;

  const card = selected && (
    <div className="relative rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-lg">
      <button type="button" onClick={closeCard} aria-label={s.closeCard} className="absolute right-2 top-2 grid size-11 place-items-center rounded-full hover:bg-ground">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
      </button>
      <p className="pr-10 text-[22px] font-extrabold">{priceText(selected)}</p>
      {unitPriceLabel({ priceUnitQ: selected.priceUnitQ, unit: selected.unit, quantity: null }) && (
        <p className="text-[15px] font-bold text-field">{unitPriceLabel({ priceUnitQ: selected.priceUnitQ, unit: selected.unit, quantity: null })}</p>
      )}
      <p className="mt-1 line-clamp-2 text-base font-semibold leading-snug">{selected.title}</p>
      <Link href={`/elan/${selected.id}`} className={buttonClass("primary", "md", "mt-3 w-full")}>{s.viewListing}</Link>
    </div>
  );

  return (
    <div className="grid h-full gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="relative h-full min-h-[360px]">
        <Map className="size-full" markers={markers} onBoundsChange={onBoundsChange} ariaLabel={s.mapLabel} />
        <div className="pointer-events-none absolute inset-x-3 top-3 z-[500] flex flex-wrap items-start justify-end gap-2">
          <p aria-live="polite" className="pointer-events-auto mr-auto max-w-[70%] rounded-full bg-white/95 px-4 py-2.5 text-[15px] font-semibold text-ink-2 shadow">
            {statusText}
          </p>
          <Link href={listHref} className={buttonClass("primary", "md", "pointer-events-auto rounded-full shadow-lg")}>
            <ListIcon />
            {s.list}
          </Link>
        </div>
        {card && <div className="absolute inset-x-3 bottom-3 z-[500] lg:hidden">{card}</div>}
      </div>

      <aside aria-label={s.selectPin} className="hidden min-h-0 flex-col gap-3 lg:flex">
        {card}
        {points.length > 0 && (
          <ul className="min-h-0 flex-1 overflow-y-auto rounded-[var(--radius-card)] border border-line bg-white">
            {points.slice(0, LIST_LIMIT).map((p) => (
              <li key={p.id} className="border-b border-line last:border-b-0">
                <a
                  href={`#pin-${p.id}`}
                  aria-current={selected?.id === p.id ? "true" : undefined}
                  className={`flex min-h-14 flex-col justify-center px-4 py-2.5 hover:bg-ground ${selected?.id === p.id ? "bg-field-soft" : ""}`}
                >
                  <span className="text-base font-extrabold">{priceText(p)}</span>
                  <span className="line-clamp-1 text-[15px] text-ink-2">{p.title}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
