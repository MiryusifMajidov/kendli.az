"use client";

import { useRef } from "react";
import type { BrowseStrings } from "@/i18n/browse";
import { FilterForm } from "./FilterForm";
import type { Filters } from "./params";

/** Phone/tablet filters: a "Filtr" button that opens the same form in a full-height modal sheet. */
export function FilterSheet({ s, districts, filters, activeCount }: { s: BrowseStrings; districts: { id: number; name: string }[]; filters: Filters; activeCount: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        className="inline-flex h-12 items-center gap-2 rounded-2xl border-[1.5px] border-line-strong bg-white px-4 text-base font-bold text-ink hover:bg-ground"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
        {s.filters}
        {activeCount > 0 && <span className="grid min-w-6 place-items-center rounded-full bg-field px-1.5 text-[13px] leading-6 text-white">{activeCount}</span>}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="browse-filter-title"
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-md bg-ground p-0 text-ink backdrop:bg-ink/40"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-3">
          <h2 id="browse-filter-title" className="text-xl font-extrabold">{s.filtersTitle}</h2>
          <button type="button" onClick={close} aria-label={s.closeFilters} className="grid size-12 place-items-center rounded-full hover:bg-ground">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="p-5">
          <FilterForm s={s} districts={districts} filters={filters} onDone={close} />
        </div>
      </dialog>
    </>
  );
}
