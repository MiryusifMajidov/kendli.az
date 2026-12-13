"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** The parts of the Web Speech API used here (not in lib.dom for every TS version). */
interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => {};

export type SpeechStatus = "idle" | "listening" | "error" | "denied";

/** Voice input in az-AZ / ru-RU. `supported` is false on the server and in browsers without the API. */
export function useSpeech(lang: "az" | "ru", onText: (text: string) => void) {
  const supported = useSyncExternalStore(noop, () => ctor() !== null, () => false);
  const [status, setStatus] = useState<SpeechStatus>("idle");
  const rec = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);

  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  useEffect(() => () => rec.current?.abort(), []);

  // An error or "permission refused" message is shown for a while, then the mic goes back to idle.
  useEffect(() => {
    if (status !== "error" && status !== "denied") return;
    const t = window.setTimeout(() => setStatus("idle"), 6000);
    return () => window.clearTimeout(t);
  }, [status]);

  const stop = useCallback(() => {
    rec.current?.stop();
  }, []);

  const start = useCallback(() => {
    const C = ctor();
    if (!C) return;
    rec.current?.abort();
    const r = new C();
    r.lang = lang === "ru" ? "ru-RU" : "az-AZ";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.continuous = false;
    let failed = false;
    // A recogniser replaced by a newer one (or aborted on unmount) must not touch the state any more.
    const current = () => rec.current === r;
    r.onresult = (e) => {
      if (!current()) return;
      const first = e.results[0]?.[0]?.transcript?.trim();
      if (first) onTextRef.current(first);
    };
    r.onerror = (e) => {
      if (!current()) return;
      failed = true;
      setStatus(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : e.error === "aborted" ? "idle" : "error");
    };
    r.onend = () => {
      if (!current()) return;
      rec.current = null;
      if (!failed) setStatus("idle");
    };
    rec.current = r;
    try {
      r.start();
      setStatus("listening");
    } catch {
      rec.current = null;
      setStatus("error");
    }
  }, [lang]);

  return { supported, status, start, stop };
}
