"use client";

import { useSyncExternalStore } from "react";

let current = 0;
const subscribers = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(cb: () => void) {
  subscribers.add(cb);
  if (!timer) {
    timer = setInterval(() => {
      current = Date.now();
      subscribers.forEach((s) => s());
    }, 60_000);
  }
  return () => {
    subscribers.delete(cb);
    if (subscribers.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot() {
  // Refresh lazily so the first client render after hydration has a real clock.
  if (Date.now() - current > 60_000) current = Date.now();
  return current;
}

/** Current time, ticking each minute on the client; null on the server so relative labels never mismatch on hydration. */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
