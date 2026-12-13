import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { getLang } from "@/i18n";
import { marketing } from "@/i18n/marketing";

export const metadata: Metadata = { title: "Səhifə tapılmadı" };

const PRIMARY = "inline-flex h-14 items-center justify-center rounded-2xl bg-field px-7 text-lg font-bold text-white hover:bg-field-dark";
const SECONDARY = "inline-flex h-14 items-center justify-center rounded-2xl border-[1.5px] border-line-strong bg-white px-7 text-lg font-bold text-ink hover:bg-ground";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center px-5">
          <Logo />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col items-center justify-center gap-5 px-5 py-16 text-center">
        <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="text-field" aria-hidden="true">
          <path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4M5 21h14" />
        </svg>
        <Suspense fallback={<NotFoundSkeleton />}>
          <NotFoundBody />
        </Suspense>
      </main>
    </div>
  );
}

function NotFoundSkeleton() {
  return (
    <div className="flex w-full flex-col items-center gap-4" aria-hidden="true">
      <div className="h-10 w-72 max-w-full animate-pulse rounded-xl bg-line" />
      <div className="h-6 w-96 max-w-full animate-pulse rounded-lg bg-line" />
      <div className="mt-2 h-14 w-56 animate-pulse rounded-2xl bg-line" />
    </div>
  );
}

async function NotFoundBody() {
  const lang = await getLang();
  const s = marketing[lang];
  return (
    <div lang={lang} className="flex w-full flex-col items-center gap-5">
      <h1 className="text-[32px] font-extrabold leading-tight tracking-tight sm:text-4xl">{s.nfTitle}</h1>
      <p className="max-w-[44ch] text-lg leading-relaxed text-ink-2">{s.nfText}</p>
      <div className="mt-2 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Link href="/elanlar" className={PRIMARY}>{s.nfListings}</Link>
        <Link href="/" className={SECONDARY}>{s.nfHome}</Link>
      </div>
    </div>
  );
}
