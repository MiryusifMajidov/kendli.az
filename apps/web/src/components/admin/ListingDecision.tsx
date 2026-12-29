"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { approveListing, rejectListing } from "@/lib/actions/admin";
import { adminErrorText, type AdminStrings } from "@/i18n/admin";
import { networkFail } from "@/lib/network-fail";
import { ReasonPicker } from "./ReasonPicker";

/**
 * Moderator decision on one listing. A hidden ("pending") listing gets Təsdiqlə / Rədd et; a live one gets
 * OK (clears its flags, keeps it live) / Sil / Gizlət (hides it with a reason the seller is told).
 */
export function ListingDecision({ id, s, live = false }: { id: string; s: AdminStrings; live?: boolean }) {
  const [mode, setMode] = useState<"idle" | "reject">("idle");
  const [reason, setReason] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const presets = [s.presetPhotos, s.presetPrice, s.presetCategory, s.presetForbidden, s.presetDuplicate, s.presetContact, s.presetScam];

  const approve = () =>
    start(async () => {
      setError(undefined);
      const r = await approveListing(id).catch(networkFail);
      if (!r.ok) setError(adminErrorText(s, r.code));
    });

  const reject = () => {
    const text = reason.trim();
    if (!text) return setFieldError(s.reasonRequired);
    if (text.length > 300) return setFieldError(s.reasonTooLong);
    setFieldError(undefined);
    start(async () => {
      setError(undefined);
      const r = await rejectListing(id, text).catch(networkFail);
      if (!r.ok) setError(adminErrorText(s, r.code));
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {mode === "idle" ? (
        <div className="flex flex-wrap gap-3">
          <Button onClick={approve} disabled={pending} className="min-w-40">{pending ? s.working : live ? s.okAction : s.approve}</Button>
          <Button variant="secondary" onClick={() => setMode("reject")} disabled={pending}>{live ? s.hideAction : s.reject}</Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4 rounded-2xl border border-line bg-ground p-4"
          onSubmit={(e) => {
            e.preventDefault();
            reject();
          }}
        >
          <h3 className="text-lg font-bold text-ink">{live ? s.hideTitle : s.rejectTitle}</h3>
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
            <Button type="submit" variant="danger" disabled={pending}>{pending ? s.working : live ? s.hideConfirm : s.rejectConfirm}</Button>
            <Button type="button" variant="ghost" onClick={() => setMode("idle")} disabled={pending}>{s.cancelAction}</Button>
          </div>
        </form>
      )}
      {error && <p role="alert" className="text-base font-semibold text-danger">{error}</p>}
    </div>
  );
}
