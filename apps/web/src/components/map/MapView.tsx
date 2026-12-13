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
  /** Land plot outline (open ring), drawn green with an outline. */
  polygon?: LatLng[] | null;
  /** In "draw" mode a map click adds a corner and corners can be dragged; each change is reported here. */
  onPolygonChange?: (points: LatLng[]) => void;
  /** "pin" (default): clicks go to onPick. "draw": clicks add plot corners. */
  mode?: "pin" | "draw";
  /** Zoom the map to the polygon when it first appears (listing page). */
  fitPolygon?: boolean;
  className?: string;
  ariaLabel: string;
}

export interface LatLng {
  lat: number;
  lng: number;
}

const AZ_CENTER = { lat: 40.4, lng: 47.8 };
const FIELD = "#146b3a";

const vertexIcon = L.divIcon({
  className: "",
  html: `<span style="display:block;width:22px;height:22px;border-radius:50%;background:#fff;border:4px solid ${FIELD};transform:translate(-50%,-50%);box-shadow:0 1px 4px rgba(0,0,0,.3)"></span>`,
  iconSize: [0, 0],
});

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
export default function MapView({
  center,
  zoom = 8,
  markers = [],
  picked,
  onPick,
  onMarkerClick,
  onBoundsChange,
  polygon,
  onPolygonChange,
  mode = "pin",
  fitPolygon = false,
  className = "",
  ariaLabel,
}: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pickMarker = useRef<L.Marker | null>(null);
  const shapeLayer = useRef<L.LayerGroup | null>(null);
  const fitted = useRef(false);
  const cb = useRef({ onPick, onMarkerClick, onBoundsChange, onPolygonChange });
  const pickedRef = useRef(picked);
  const polygonRef = useRef(polygon);
  const modeRef = useRef(mode);
  // Latest callbacks, accepted point, outline and mode, read by Leaflet's event handlers.
  useEffect(() => {
    cb.current = { onPick, onMarkerClick, onBoundsChange, onPolygonChange };
    pickedRef.current = picked;
    polygonRef.current = polygon;
    modeRef.current = mode;
  });

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(center ?? picked ?? AZ_CENTER, zoom);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    shapeLayer.current = L.layerGroup().addTo(m);
    m.on("click", (e) => {
      const p = { lat: e.latlng.lat, lng: e.latlng.lng };
      if (modeRef.current === "draw") cb.current.onPolygonChange?.([...(polygonRef.current ?? []), p]);
      else cb.current.onPick?.(p);
    });
    const report = () => {
      const b = m.getBounds();
      cb.current.onBoundsChange?.([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    };
    m.on("moveend", report);
    map.current = m;
    report();
    // The container changes size (full-screen mode, phone rotation): let Leaflet re-measure it.
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current);
    return () => {
      ro.disconnect();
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

  // Quick taps while drawing must add corners, not zoom in.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (mode === "draw") m.doubleClickZoom.disable();
    else m.doubleClickZoom.enable();
  }, [mode]);

  useEffect(() => {
    const m = map.current;
    const g = shapeLayer.current;
    if (!m || !g) return;
    g.clearLayers();
    const pts = polygon ?? [];
    if (pts.length === 0) return;
    const latlngs = pts.map((p) => L.latLng(p.lat, p.lng));
    const style = { color: FIELD, weight: 3, fillColor: FIELD, fillOpacity: 0.28, interactive: false };
    if (pts.length >= 3) L.polygon(latlngs, style).addTo(g);
    else if (pts.length === 2) L.polyline(latlngs, style).addTo(g);
    if (mode === "draw") {
      pts.forEach((p, i) => {
        const v = L.marker([p.lat, p.lng], { icon: vertexIcon, draggable: true, keyboard: false }).addTo(g);
        v.on("dragend", () => {
          const ll = v.getLatLng();
          const next = [...(polygonRef.current ?? [])];
          next[i] = { lat: ll.lat, lng: ll.lng };
          cb.current.onPolygonChange?.(next);
        });
      });
    }
    if (fitPolygon && !fitted.current && pts.length >= 3) {
      fitted.current = true;
      m.fitBounds(L.latLngBounds(latlngs), { padding: [32, 32], maxZoom: 18 });
    }
  }, [polygon, mode, fitPolygon]);

  return <div ref={el} role="application" aria-label={ariaLabel} className={`z-0 overflow-hidden rounded-[var(--radius-card)] border border-line ${className}`} />;
}
