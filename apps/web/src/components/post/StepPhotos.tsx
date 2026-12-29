"use client";

import type { PostStrings } from "@/i18n/post";
import { fmt, MAX_PHOTOS, type Errors, type PhotoItem } from "./model";

interface Props {
  photos: PhotoItem[];
  s: PostStrings;
  errors: Errors;
  notices: string[];
  onAdd: (files: File[]) => void;
  /** Left out where the order cannot be changed. */
  onMove?: (index: number, dir: -1 | 1) => void;
  onRemove: (key: string) => void;
}

const ICON = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export function StepPhotos({ photos, s, errors, notices, onAdd, onMove, onRemove }: Props) {
  const full = photos.length >= MAX_PHOTOS;
  const iconBtn = "grid size-11 place-items-center rounded-full bg-white/95 text-ink shadow transition hover:bg-white disabled:opacity-40";

  return (
    <div id="f-photos" tabIndex={-1} className="flex flex-col gap-5 outline-none">
      <div className="flex flex-col gap-1">
        <p className="text-lg font-bold">{s.photosTitle}</p>
        <p className="text-base text-muted">{s.photosHelp}</p>
      </div>

      <div className="flex gap-3 rounded-2xl bg-field-soft p-4 text-[15px] leading-relaxed text-field-dark">
        <svg {...ICON} className="mt-0.5 shrink-0"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
        <p>{s.photosTip}</p>
      </div>

      {!full && (
        <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed border-line-strong bg-white p-6 text-center transition hover:border-field hover:bg-field-soft/40 focus-within:border-field focus-within:ring-4 focus-within:ring-field/20">
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) onAdd(files);
            }}
          />
          <span className="grid size-14 place-items-center rounded-full bg-field text-white">
            <svg {...ICON} width={28} height={28}><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z" /><circle cx="12" cy="13" r="3" /></svg>
          </span>
          <span className="text-lg font-bold">{photos.length ? s.addMore : s.addPhotos}</span>
          <span className="text-sm text-muted">{fmt(s.photosCount, { n: photos.length })}</span>
        </label>
      )}

      {(notices.length > 0 || errors.photos) && (
        <div role="alert" className="flex flex-col gap-1 text-[15px] font-semibold text-danger">
          {errors.photos && <p>{errors.photos}</p>}
          {notices.map((n, i) => <p key={i}>{n}</p>)}
        </div>
      )}

      {photos.length > 0 && (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((p, i) => (
            <li key={p.key} className="relative overflow-hidden rounded-2xl border border-line bg-white">
              <div className="aspect-[4/3] bg-line">
                {p.url ? (
                  <img src={p.url} alt={fmt(s.photoN, { n: i + 1 })} className="size-full object-cover" />
                ) : (
                  <span className="grid size-full animate-pulse place-items-center text-sm font-semibold text-muted">{s.preparing}</span>
                )}
              </div>
              {i === 0 && <span className="absolute left-2 top-2 rounded-md bg-field px-2 py-1 text-xs font-extrabold text-white">{s.mainPhoto}</span>}
              <div className="flex items-center justify-between gap-1 p-1.5">
                {onMove && (
                  <div className="flex gap-1">
                    <button type="button" className={iconBtn} disabled={i === 0} onClick={() => onMove(i, -1)} aria-label={`${s.moveLeft} (${fmt(s.photoN, { n: i + 1 })})`}>
                      <svg {...ICON}><path d="m15 18-6-6 6-6" /></svg>
                    </button>
                    <button type="button" className={iconBtn} disabled={i === photos.length - 1} onClick={() => onMove(i, 1)} aria-label={`${s.moveRight} (${fmt(s.photoN, { n: i + 1 })})`}>
                      <svg {...ICON}><path d="m9 18 6-6-6-6" /></svg>
                    </button>
                  </div>
                )}
                <button type="button" className={`${iconBtn} ml-auto text-danger`} onClick={() => onRemove(p.key)} aria-label={`${s.removePhoto} (${fmt(s.photoN, { n: i + 1 })})`}>
                  <svg {...ICON}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" /></svg>
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {photos.length === 0 && <p className="text-[15px] text-muted">{s.noPhotosNote}</p>}
    </div>
  );
}
