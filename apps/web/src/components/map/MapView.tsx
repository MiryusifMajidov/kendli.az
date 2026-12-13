"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useRef } from "react";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  /** Short text on the pin, e.g. "85 min ₼". */
  label?: string;
  href?: string;
}

interface Props {
  center?: { lat: number; lng: number };
  zoom?: number;
  markers?: MapMarker[];
  /** When set, a click on the map moves a single draggable pin and reports its position. */
  picked?: { lat: number; lng: number } | null;
  /** Return false to reject the point: a dragged pin then snaps back to `picked`. */
  onPick?: (p: { lat: number; lng: number }) => void | boolean;
  /** Called with the marker id when a listing pin is clicked (before following its href, if any). */
  onMarkerClick?: (id: string) => void;
  onBoundsChange?: (bbox: [number, number, number, number]) => void;
  className?: string;
  ariaLabel: string;
}

const AZ_CENTER = { lat: 40.4, lng: 47.8 };

function pinIcon(label?: string) {
  return L.divIcon({
    className: "",
    html: label
      ? `<span style="display:inline-block;white-space:nowrap;padding:4px 10px;border-radius:999px;background:#fff;border:2px solid #146b3a;font:800 13px Onest,system-ui,sans-serif;color:#161a16;box-shadow:0 2px 8px rgba(0,0,0,.2);transform:translate(-50%,-100%)">${label.replace(/[<>&]/g, "")}</span>`
      : `<span style="display:block;width:28px;height:28px;border-radius:50% 50% 50% 4px;background:#146b3a;transform:translate(-50%,-100%) rotate(-45deg);box-shadow:0 3px 8px rgba(0,0,0,.25)"></span>`,
    iconSize: [0, 0],
  });
}

/** OpenStreetMap via Leaflet. Shows listing pins, or lets a seller pick the plot's position. */
export default function MapView({ center, zoom = 8, markers = [], picked, onPick, onMarkerClick, onBoundsChange, className = "", ariaLabel }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pickMarker = useRef<L.Marker | null>(null);
  const cb = useRef({ onPick, onMarkerClick, onBoundsChange });
  const pickedRef = useRef(picked);
  // Latest callbacks and accepted point, read by Leaflet's event handlers.
  useEffect(() => {
    cb.current = { onPick, onMarkerClick, onBoundsChange };
    pickedRef.current = picked;
  });

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(center ?? picked ?? AZ_CENTER, zoom);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on("click", (e) => cb.current.onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    const report = () => {
      const b = m.getBounds();
      cb.current.onBoundsChange?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    };
    m.on("moveend", report);
    map.current = m;
    report();
    return () => {
      m.remove();
      map.current = null;
    };
    // The map is created once; later prop changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    for (const mk of markers) {
      const marker = L.marker([mk.lat, mk.lng], { icon: pinIcon(mk.label), keyboard: true, title: mk.label ?? "" });
      marker.on("click", () => {
        cb.current.onMarkerClick?.(mk.id);
        if (mk.href) window.location.href = mk.href;
      });
      marker.addTo(g);
    }
  }, [markers]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (picked) {
      if (!pickMarker.current) {
        pickMarker.current = L.marker([picked.lat, picked.lng], { icon: pinIcon(), draggable: true }).addTo(m);
        pickMarker.current.on("dragend", () => {
          const marker = pickMarker.current;
          if (!marker) return;
          const p = marker.getLatLng();
          if (cb.current.onPick?.({ lat: p.lat, lng: p.lng }) === false) {
            // Rejected (e.g. outside Azerbaijan): put the pin back where the last accepted point is.
            const prev = pickedRef.current;
            if (prev) marker.setLatLng([prev.lat, prev.lng]);
          }
        });
      } else {
        pickMarker.current.setLatLng([picked.lat, picked.lng]);
      }
    } else if (pickMarker.current) {
      pickMarker.current.remove();
      pickMarker.current = null;
    }
  }, [picked]);

  return <div ref={el} role="application" aria-label={ariaLabel} className={`z-0 overflow-hidden rounded-[var(--radius-card)] border border-line ${className}`} />;
}
