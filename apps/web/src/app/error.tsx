"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { errorText } from "@/i18n/marketing";

type Lang = "az" | "ru";

const noop = () => () => {};
const readLang = (): Lang => (/(?:^|;\s*)kd_lang=ru(?:;|$)/.test(document.cookie) ? "ru" : "az");
const serverLang = (): Lang => "az";

/** Error boundary for every route. The language comes from the kd_lang cookie (not httpOnly); AZ when unknown. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const lang = useSyncExternalStore(noop, readLang, serverLang);
  const s = errorText[lang];

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" lang={lang} className="mx-auto flex min-h-[60dvh] w-full max-w-[640px] flex-col items-center justify-center gap-5 px-5 py-16 text-center">
      <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-danger" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
      <h1 className="text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">{s.title}</h1>
      <p className="max-w-[44ch] text-lg leading-relaxed text-ink-2">{s.text}</p>
      <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex h-14 items-center justify-center rounded-2xl bg-field px-7 text-lg font-bold text-white hover:bg-field-dark"
        >
          {s.retry}
        </button>
        <Link href="/" className="inline-flex h-14 items-center justify-center rounded-2xl border-[1.5px] border-line-strong bg-white px-7 text-lg font-bold text-ink hover:bg-ground">
          {s.home}
        </Link>
      </div>
    </div>
  );
}
