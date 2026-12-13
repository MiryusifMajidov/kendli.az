/* eslint-disable @next/next/no-img-element -- private ID photos are streamed through our own route handler, not next/image. */
"use client";

import { useState } from "react";

/** One private ID photo. Images are purged some days after a decision, so a failed load shows plain text. */
export function VerificationImage({ src, alt, missingLabel }: { src: string; alt: string; missingLabel: string }) {
  const [missing, setMissing] = useState(false);
  if (missing) {
    return (
      <p className="flex aspect-[4/3] w-full items-center justify-center rounded-2xl border border-line bg-ground p-4 text-center text-base font-semibold text-ink-2">
        {missingLabel}
      </p>
    );
  }
  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className="block overflow-hidden rounded-2xl border border-line bg-ground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-field/30"
    >
      <img src={src} alt={alt} onError={() => setMissing(true)} className="aspect-[4/3] w-full object-contain" />
    </a>
  );
}
