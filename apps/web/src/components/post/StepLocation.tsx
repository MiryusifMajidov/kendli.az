"use client";

import { useEffect, useRef, useState } from "react";
import { Map } from "@/components/map";
import { checkOutline, plotAreaText } from "@/components/map/geometry";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import type { PostStrings } from "@/i18n/post";
import { api } from "@/lib/api";
import { DISTRICT_ZOOM, districtCenter } from "./districtCenters";
import { areaMismatch, boundaryText, drawnSot, fmt, inAz, typedSot, type District, type Draft, type Errors, type Lang, type LatLng } from "./model";

interface Props {
  d: Draft;
  set: (patch: Partial<Draft>) => void;
  s: PostStrings;
  errors: Errors;
  districts: District[];
  lang: Lang;
}

interface Village {
  id: number;
  name: string;
}

export function StepLocation({ d, set, s, errors, districts, lang }: Props) {
  const [suggestions, setSuggestions] = useState<Village[]>([]);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [locating, setLocating] = useState(false);
  const [mapView, setMapView] = useState<{ key: number; center?: LatLng; zoom: number }>(() => {
    if (d.location) return { key: 0, center: d.location, zoom: 13 };
    // A draft with a district but no pin opens on that district.
    const c = districtCenter(districts.find((x) => x.id === d.districtId));
    return c ? { key: 0, center: c, zoom: DISTRICT_ZOOM } : { key: 0, zoom: 8 };
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  const isLand = d.category === "land";
  // Land sellers can outline the plot; everyone else only places a pin.
  const [mode, setMode] = useState<"pin" | "draw">("pin");
  const drawing = isLand && mode === "draw";
  const [full, setFull] = useState(false);
  // Coming back to this step with a plot already drawn: open the map on the plot, once.
  const [fitOnOpen] = useState(() => isLand && d.boundary.length >= 3);
  const expandBtn = useRef<HTMLButtonElement>(null);

  // Full-screen map: Escape closes it, the page behind does not scroll, focus returns to the button.
  useEffect(() => {
    if (!full) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    const btn = expandBtn.current;
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      btn?.focus();
    };
  }, [full]);

  const units = { sot: s.plotUnitSot, ha: s.plotUnitHa };
  const drawn = isLand ? drawnSot(d.boundary) : null;
  const typed = isLand ? typedSot(d) : null;
  const mismatch = areaMismatch(drawn, typed);

  function changeOutline(points: LatLng[]) {
    if (points.length > d.boundary.length && !inAz(points[points.length - 1])) {
      setStatus({ text: s.boundary_outside_azerbaijan, error: true });
      return;
    }
    set({ boundary: points });
    setStatus(null);
  }

  function finishOutline() {
    const reason = checkOutline(d.boundary);
    if (reason) {
      setStatus({ text: boundaryText(reason, s), error: true });
      return;
    }
    setMode("pin");
    setStatus({ text: fmt(s.plotSaved, { area: plotAreaText(drawn ?? 0, lang, units) }) });
  }

  function searchVillages(districtId: number | null, q: string) {
    if (timer.current) clearTimeout(timer.current);
    const id = ++seq.current;
    if (!districtId) {
      setSuggestions([]);
      return;
    }
    timer.current = setTimeout(() => {
      api<Village[]>(`/geo/districts/${districtId}/villages?q=${encodeURIComponent(q.trim())}&lang=${lang}`)
        .then((list) => {
          if (id === seq.current) setSuggestions(list.slice(0, 8));
        })
        .catch(() => {
          if (id === seq.current) setSuggestions([]);
        });
    }, 250);
  }

  async function detectDistrict(p: LatLng, force: boolean, note = "") {
    try {
      const r = await api<{ district: { id: number; name: string } | null }>(`/geo/reverse?lat=${p.lat.toFixed(5)}&lng=${p.lng.toFixed(5)}&lang=${lang}`);
      if (r.district && (force || !d.districtId)) {
        set({ districtId: r.district.id });
        setStatus({ text: [fmt(s.districtDetected, { name: r.district.name }), note].filter(Boolean).join(". ") });
      }
    } catch {
      // The district can still be chosen by hand.
    }
  }

  /** False when the point is outside Azerbaijan, so a dragged map pin snaps back to the last accepted point. */
  function pick(p: LatLng, force = false): boolean {
    if (!inAz(p)) {
      setStatus({ text: s.locationOutside, error: true });
      return false;
    }
    set({ location: p });
    setStatus({ text: s.pinSet });
    void detectDistrict(p, force);
    return true;
  }

  function myLocation() {
    if (!("geolocation" in navigator)) {
      setStatus({ text: s.locationDenied, error: true });
      return;
    }
    setLocating(true);
    setStatus({ text: s.locating });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const exact = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (isLand || !inAz(exact)) {
          if (inAz(exact)) setMapView((v) => ({ key: v.key + 1, center: exact, zoom: 14 }));
          pick(exact, true);
          return;
        }
        // Everyone sees the point, and this button is mostly pressed at home: about 1 km is enough
        // unless the land itself is for sale. The seller can still move the pin to the exact place.
        const near = { lat: Math.round(exact.lat * 100) / 100, lng: Math.round(exact.lng * 100) / 100 };
        setMapView((v) => ({ key: v.key + 1, center: near, zoom: 13 }));
        set({ location: near });
        setStatus({ text: s.pinApprox });
        void detectDistrict(exact, true, s.pinApprox);
      },
      () => {
        setLocating(false);
        setStatus({ text: s.locationDenied, error: true });
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  const showSuggestions = suggestions.length > 0 && !suggestions.some((v) => v.name === d.village);

  return (
    <div className="flex flex-col gap-6">
      <Field label={s.district} htmlFor="f-districtId" error={errors.districtId}>
        <select
          id="f-districtId"
          value={d.districtId ?? ""}
          aria-invalid={!!errors.districtId || undefined}
          onChange={(e) => {
            const id = e.target.value ? Number(e.target.value) : null;
            set({ districtId: id });
            // Show the chosen district so the seller can tap the plot.
            const c = districtCenter(districts.find((x) => x.id === id));
            if (c) setMapView((v) => ({ key: v.key + 1, center: c, zoom: DISTRICT_ZOOM }));
            searchVillages(id, d.village);
          }}
          className={`h-14 w-full rounded-2xl border-[1.5px] bg-white px-4 text-[17px] font-medium text-ink outline-none focus:border-field focus:ring-4 focus:ring-field/15 ${errors.districtId ? "border-danger" : "border-line-strong"}`}
        >
          <option value="">{s.chooseDistrict}</option>
          {districts.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </select>
      </Field>

      <div className="flex flex-col gap-2">
        <Field label={`${s.village} (${s.optional})`} htmlFor="f-village" error={errors.village} hint={s.villageHint}>
          <Input
            id="f-village"
            value={d.village}
            maxLength={80}
            autoComplete="off"
            enterKeyHint="done"
            invalid={!!errors.village}
            onFocus={() => searchVillages(d.districtId, d.village)}
            // Enter only closes the keyboard: submitting this step publishes the listing at once.
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onChange={(e) => {
              set({ village: e.target.value });
              searchVillages(d.districtId, e.target.value);
            }}
          />
        </Field>
        {showSuggestions && (
          <div className="rounded-2xl border border-line bg-white p-2">
            <p className="px-2 pb-1 text-[13px] font-semibold text-muted">{s.villageSuggestions}</p>
            <ul className="flex flex-wrap gap-2">
              {suggestions.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => {
                      set({ village: v.name });
                      setSuggestions([]);
                    }}
                    className="h-11 rounded-full border-[1.5px] border-line-strong bg-white px-4 text-[15px] font-semibold hover:bg-ground"
                  >
                    {v.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <section id="f-location" tabIndex={-1} aria-labelledby="map-h" className="flex flex-col gap-3 outline-none">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 id="map-h" className="text-[15px] font-semibold">{s.mapTitle} ({s.optional})</h3>
            <p className="text-[13px] text-muted">{s.mapHint}</p>
          </div>
          <div className="flex gap-2">
            {d.location && (
              <Button type="button" variant="ghost" size="sm" className="h-11" onClick={() => { set({ location: null }); setStatus(null); }}>
                {s.clearPin}
              </Button>
            )}
            <Button type="button" variant="secondary" size="sm" className="h-11" onClick={myLocation} disabled={locating}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="8" /></svg>
              {locating ? s.locating : s.myLocation}
            </Button>
          </div>
        </div>
        {isLand && (
          <div role="group" aria-label={s.mapModes} className="grid grid-cols-2 gap-2 sm:max-w-md">
            {(["pin", "draw"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => {
                  setMode(m);
                  setStatus(m === "draw" ? { text: s.drawHint } : null);
                }}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-line-strong bg-white px-3 text-[15px] font-bold text-ink hover:bg-ground aria-pressed:border-field aria-pressed:bg-field-soft aria-pressed:text-field-dark"
              >
                {m === "pin" ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M4 7l7-4 9 5-3 12-11-2z" /></svg>
                )}
                {m === "pin" ? s.modePin : s.modeDraw}
              </button>
            ))}
          </div>
        )}

        {/* The same element tree in both sizes, so the Leaflet map is kept (not rebuilt) when it goes full screen. */}
        <div
          role={full ? "dialog" : undefined}
          aria-modal={full || undefined}
          aria-label={full ? s.mapTitle : undefined}
          className={full ? "fixed inset-0 z-50 flex flex-col gap-3 bg-ground p-3 sm:p-4" : "flex flex-col gap-3"}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={full ? "text-lg font-extrabold" : "sr-only"}>{drawing ? s.modeDraw : s.mapTitle}</p>
            <Button
              ref={expandBtn}
              type="button"
              variant="secondary"
              size="sm"
              className={full ? "h-12" : "h-11"}
              onClick={() => setFull((v) => !v)}
              aria-pressed={full}
            >
              {full ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
              )}
              {full ? s.shrinkMap : s.expandMap}
            </Button>
          </div>
          <div className={full ? "min-h-0 flex-1" : "h-[420px] sm:h-[520px]"}>
            <Map
              key={mapView.key}
              center={mapView.center}
              zoom={mapView.zoom}
              picked={d.location}
              onPick={(p) => pick(p)}
              mode={drawing ? "draw" : "pin"}
              polygon={isLand ? d.boundary : null}
              onPolygonChange={changeOutline}
              fitPolygon={fitOnOpen && mapView.key === 0}
              ariaLabel={drawing ? s.drawMapLabel : s.mapLabel}
              className={`size-full ${drawing ? "cursor-crosshair!" : ""}`}
            />
          </div>
          {drawing && (
            <div className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-3">
              <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[15px]">
                <span className="font-semibold text-ink-2">{fmt(s.plotCorners, { n: d.boundary.length })}</span>
                <span aria-live="polite" className="text-lg font-extrabold text-field-dark">
                  {drawn != null ? fmt(s.plotArea, { area: plotAreaText(drawn, lang, units) }) : s.plotNeedMore}
                </span>
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Button type="button" variant="secondary" size="sm" className="h-12" disabled={d.boundary.length === 0} onClick={() => changeOutline(d.boundary.slice(0, -1))}>
                  {s.undoPoint}
                </Button>
                <Button type="button" variant="secondary" size="sm" className="h-12" disabled={d.boundary.length === 0} onClick={() => { set({ boundary: [] }); setStatus({ text: s.drawHint }); }}>
                  {s.clearPlot}
                </Button>
                <Button type="button" size="sm" className="h-12" onClick={finishOutline}>
                  {s.finishPlot}
                </Button>
              </div>
              {full && status && (
                <p className={`text-[15px] font-semibold ${status.error ? "text-danger" : "text-ink-2"}`}>{status.text}</p>
              )}
            </div>
          )}
          {full && !drawing && status && (
            <p className={`text-[15px] font-semibold ${status.error ? "text-danger" : "text-field"}`}>{status.text}</p>
          )}
        </div>

        <p aria-live="polite" className={`min-h-6 text-[15px] font-semibold ${status?.error || errors.location ? "text-danger" : "text-field"}`}>
          {errors.location ?? status?.text ?? ""}
        </p>
        {isLand && !drawing && drawn != null && (
          <p className="text-[15px] font-bold text-field-dark">{fmt(s.plotArea, { area: plotAreaText(drawn, lang, units) })}</p>
        )}
        {mismatch && drawn != null && typed != null && (
          <p role="status" className="rounded-2xl bg-[#fff1d6] p-4 text-[15px] font-semibold text-[#7a4e00]">
            {fmt(s.plotMismatch, { drawn: plotAreaText(drawn, lang, units), typed: plotAreaText(typed, lang, units) })}
          </p>
        )}
        {errors.boundary && (
          <p id="f-boundary" tabIndex={-1} role="alert" className="text-[15px] font-semibold text-danger outline-none">{errors.boundary}</p>
        )}
        {isLand && d.boundary.length === 0 && !drawing && <p className="text-[13px] text-muted">{s.plotNote}</p>}
      </section>
    </div>
  );
}
