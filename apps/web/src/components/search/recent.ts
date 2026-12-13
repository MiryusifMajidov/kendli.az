"use client";

import { useSyncExternalStore } from "react";

/** Recent searches live only in this browser: just the query strings, newest first, at most 10. */
const KEY = "kd_recent_searches";
const MAX = 10;
const EVENT = "kd-recent-searches";
const EMPTY: string[] = [];

let cacheRaw: string | null = null;
let cacheList: string[] = EMPTY;

function read(): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cacheRaw) return cacheList;
  cacheRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cacheList = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && x.trim() !== "").slice(0, MAX) : EMPTY;
  } catch {
    cacheList = EMPTY;
  }
  return cacheList;
}

function write(list: string[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    // Private mode or full storage: recent searches are a convenience only.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

export function useRecentSearches(): string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

const norm = (q: string) => q.trim().replace(/\s+/g, " ");

export function addRecentSearch(q: string) {
  const v = norm(q);
  if (v.length < 2 || v.length > 100) return;
  const key = v.toLocaleLowerCase();
  write([v, ...read().filter((x) => x.toLocaleLowerCase() !== key)]);
}

export function removeRecentSearch(q: string) {
  write(read().filter((x) => x !== q));
}

export function clearRecentSearches() {
  write([]);
}
