"use client";

import { useState } from "react";
import { fmt, type ListingStrings } from "@/i18n/listing";
import { ChevronLeft, ChevronRight } from "./Icons";
import type { PhotoUrls } from "./types";

/** Large main photo (1600px), thumbnail strip, arrow buttons and ←/→ keys. */
export function Gallery({ photos, fallback, title, badges, s }: { photos: { id: string; urls: PhotoUrls }[]; fallback: string; title: string; badges?: React.ReactNode; s: ListingStrings }) {
  const [i, setI] = useState(0);
  const total = photos.length;
  const go = (d: number) => total > 1 && setI((v) => (v + d + total) % total);

  if (total === 0) {
    return (
      <div className="relative overflow-hidden rounded-3xl bg-line">
        <img src={fallback} alt="" className="aspect-[4/3] w-full object-cover opacity-90 sm:aspect-[16/10]" />
        {badges && <div className="absolute left-3 top-3 flex gap-1.5">{badges}</div>}
      </div>
    );
  }

  const current = photos[i];
  return (
    <section
      aria-roledescription="carousel"
      aria-label={s.photos}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
        if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      }}
      className="flex flex-col gap-3 rounded-3xl"
    >
      <p className="sr-only">{s.galleryHint}</p>
      <div className="relative overflow-hidden rounded-3xl bg-ink">
        <img
          key={current.id}
          src={current.urls[1600]}
          srcSet={`${current.urls[960]} 960w, ${current.urls[1600]} 1600w`}
          sizes="(min-width: 1024px) 820px, 100vw"
          alt={fmt(s.photoOf, { n: i + 1, total }) + ` — ${title}`}
          className="aspect-[4/3] w-full object-contain sm:aspect-[16/10]"
          fetchPriority={i === 0 ? "high" : "auto"}
        />
        {badges && <div className="absolute left-3 top-3 flex gap-1.5">{badges}</div>}
        <span aria-live="polite" className="absolute bottom-3 right-3 rounded-full bg-ink/75 px-3 py-1 text-sm font-bold text-white">
          {i + 1} / {total}
        </span>
        {total > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={s.prevPhoto} className="absolute left-3 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow hover:bg-white">
              <ChevronLeft />
            </button>
            <button type="button" onClick={() => go(1)} aria-label={s.nextPhoto} className="absolute right-3 top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-ink shadow hover:bg-white">
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      {total > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {photos.map((p, n) => (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setI(n)}
                aria-label={fmt(s.showPhoto, { n: n + 1 })}
                aria-current={n === i ? "true" : undefined}
                className={`block h-16 w-20 overflow-hidden rounded-xl border-[3px] transition sm:h-20 sm:w-28 ${n === i ? "border-field" : "border-transparent opacity-75 hover:opacity-100"}`}
              >
                <img src={p.urls[400]} alt="" loading="lazy" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
