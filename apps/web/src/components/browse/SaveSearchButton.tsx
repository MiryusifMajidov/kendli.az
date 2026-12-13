"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import type { BrowseStrings } from "@/i18n/browse";
import { saveSearch } from "@/app/(platform)/elanlar/actions";
import { savedSearchError } from "./summary";

/** Saves the current filters for a signed-in user; an expired session is sent to the login page and back. */
export function SaveSearchButton({ s, queryString, label }: { s: BrowseStrings; queryString: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ kind: "idle" } | { kind: "saved" } | { kind: "error"; message: string }>({ kind: "idle" });
  const next = `/elanlar${queryString ? `?${queryString}` : ""}`;

  function onClick() {
    start(async () => {
      const res = await saveSearch(queryString, label).catch(() => ({ ok: false as const, code: "network" }));
      if (res.ok) setState({ kind: "saved" });
      else if (res.code === "unauthorized") router.push(`/giris?next=${encodeURIComponent(next)}`);
      else setState({ kind: "error", message: savedSearchError(s, res.code) });
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      {state.kind !== "saved" && (
        <Button type="button" variant="secondary" onClick={onClick} disabled={pending} aria-busy={pending}>
          <BellIcon />
          {pending ? s.saving : s.saveSearch}
        </Button>
      )}
      <p aria-live="polite" className="text-[15px]">
        {state.kind === "saved" && (
          <span className="font-semibold text-field-dark">
            {s.saved}{" "}
            <Link href="/elanlar/axtarislarim" className="underline underline-offset-2">{s.mySearches}</Link>
          </span>
        )}
        {state.kind === "error" && <span role="alert" className="font-semibold text-danger">{state.message}</span>}
      </p>
    </div>
  );
}

export function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
