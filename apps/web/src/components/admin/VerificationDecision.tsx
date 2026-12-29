"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { decideVerification } from "@/lib/actions/admin";
import { adminErrorText, type AdminStrings } from "@/i18n/admin";
import { networkFail } from "@/lib/network-fail";
import { ReasonPicker } from "./ReasonPicker";

export function VerificationDecision({ id, s }: { id: string; s: AdminStrings }) {
  const [mode, setMode] = useState<"idle" | "reject">("idle");
  const [reason, setReason] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const presets = [s.vPresetBlurry, s.vPresetMismatch, s.vPresetPartial, s.vPresetExpired];

  const decide = (approved: boolean) => {
    const text = reason.trim();
    if (!approved) {
      if (!text) return setFieldError(s.reasonRequired);
      if (text.length > 300) return setFieldError(s.reasonTooLong);
    }
    setFieldError(undefined);
    start(async () => {
      setError(undefined);
      const r = await decideVerification(id, approved, approved ? undefined : text).catch(networkFail);
      if (!r.ok) setError(adminErrorText(s, r.code));
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {mode === "idle" ? (
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => decide(true)} disabled={pending} className="min-w-40">{pending ? s.working : s.vApprove}</Button>
          <Button variant="secondary" onClick={() => setMode("reject")} disabled={pending}>{s.vReject}</Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4 rounded-2xl border border-line bg-ground p-4"
          onSubmit={(e) => {
            e.preventDefault();
            decide(false);
          }}
        >
          <h3 className="text-lg font-bold text-ink">{s.rejectTitle}</h3>
          <ReasonPicker
            value={reason}
            onChange={(v) => {
              setReason(v);
              setFieldError(undefined);
            }}
            presets={presets}
            label={s.rejectReasonLabel}
            presetsLabel={s.presetsLabel}
            hint={s.rejectHint}
            error={fieldError}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="danger" disabled={pending}>{pending ? s.working : s.rejectConfirm}</Button>
            <Button type="button" variant="ghost" onClick={() => setMode("idle")} disabled={pending}>{s.cancelAction}</Button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-base font-semibold text-danger">{error}</p>}
    </div>
  );
}
