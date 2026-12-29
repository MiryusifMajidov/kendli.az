"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { decideReport } from "@/lib/actions/admin";
import { adminErrorText, type AdminStrings } from "@/i18n/admin";
import { networkFail } from "@/lib/network-fail";

/** Upholding can block a user or reject a listing, so it asks once more before acting. */
export function ReportDecision({ reportId, consequence, s }: { reportId: string; consequence: string; s: AdminStrings }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const decide = (upheld: boolean) =>
    start(async () => {
      setError(undefined);
      const r = await decideReport(reportId, upheld).catch(networkFail);
      if (!r.ok) setError(adminErrorText(s, r.code));
    });

  return (
    <div className="flex flex-col gap-3">
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-ground p-4">
          <p className="text-base font-semibold text-ink">{s.areYouSure} {consequence}</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="danger" onClick={() => decide(true)} disabled={pending}>{pending ? s.working : s.confirmUphold}</Button>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>{s.cancelAction}</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setConfirming(true)} disabled={pending}>{s.uphold}</Button>
          <Button variant="secondary" onClick={() => decide(false)} disabled={pending}>{pending ? s.working : s.dismiss}</Button>
        </div>
      )}
      {!confirming && <p className="text-sm text-muted">{consequence}</p>}
      {error && <p role="alert" className="text-base font-semibold text-danger">{error}</p>}
    </div>
  );
}
