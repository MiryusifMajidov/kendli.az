"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { fill, type BrowseStrings } from "@/i18n/browse";
import { deleteSavedSearch } from "@/app/(platform)/elanlar/actions";
import { savedSearchError } from "./summary";

export function DeleteSavedSearchButton({ id, label, s }: { id: string; label: string; s: BrowseStrings }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onClick() {
    setError(null);
    start(async () => {
      const res = await deleteSavedSearch(id).catch(() => ({ ok: false as const, code: "network" }));
      if (res.ok) return;
      if (res.code === "unauthorized") router.push(`/giris?next=${encodeURIComponent("/elanlar/axtarislarim")}`);
      else setError(savedSearchError(s, res.code));
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" variant="secondary" onClick={onClick} disabled={pending} aria-busy={pending} aria-label={fill(s.removeLabel, { label })}>
        {pending ? s.removing : s.remove}
      </Button>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}
