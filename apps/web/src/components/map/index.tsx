"use client";

import dynamic from "next/dynamic";

/** Leaflet touches `window`, so the map only renders in the browser. */
export const Map = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse rounded-[var(--radius-card)] bg-line" />,
});
export type { LatLng, MapMarker } from "./MapView";
