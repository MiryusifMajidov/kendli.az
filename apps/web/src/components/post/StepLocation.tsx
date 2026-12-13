"use client";

import { useRef, useState } from "react";
import { Map } from "@/components/map";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import type { PostStrings } from "@/i18n/post";
import { api } from "@/lib/api";
import { DISTRICT_ZOOM, districtCenter } from "./districtCenters";
import { fmt, inAz, type District, type Draft, type Errors, type Lang, type LatLng } from "./model";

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

  async function detectDistrict(p: LatLng, force: boolean) {
    try {
      const r = await api<{ district: { id: number; name: string } | null }>(`/geo/reverse?lat=${p.lat.toFixed(5)}&lng=${p.lng.toFixed(5)}&lang=${lang}`);
      if (r.district && (force || !d.districtId)) {
        set({ districtId: r.district.id });
        setStatus({ text: fmt(s.districtDetected, { name: r.district.name }) });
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
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (inAz(p)) setMapView((v) => ({ key: v.key + 1, center: p, zoom: 14 }));
        pick(p, true);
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
            invalid={!!errors.village}
            onFocus={() => searchVillages(d.districtId, d.village)}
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
        <div className="h-[300px] sm:h-[380px]">
          <Map key={mapView.key} center={mapView.center} zoom={mapView.zoom} picked={d.location} onPick={(p) => pick(p)} ariaLabel={s.mapLabel} className="size-full" />
        </div>
        <p aria-live="polite" className={`min-h-6 text-[15px] font-semibold ${status?.error || errors.location ? "text-danger" : "text-field"}`}>
          {errors.location ?? status?.text ?? ""}
        </p>
      </section>
    </div>
  );
}
