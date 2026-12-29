"use client";

import { useId, useState, useTransition } from "react";
import { reportSeller } from "@/lib/actions/account";
import { Textarea } from "@/components/ui/Field";
import { errorText, type AccountErrorStrings, type AccountStrings } from "@/i18n/account";
import { networkFail } from "@/lib/network-fail";
import { ConfirmDialog } from "./ConfirmDialog";

const REASONS = ["fraud", "fake", "offensive", "other"] as const;

export function ReportSeller({ sellerId, s, cancel, errors }: { sellerId: string; s: AccountStrings; cancel: string; errors: AccountErrorStrings }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]>("fraud");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  if (sent) return <p role="status" className="text-base font-semibold text-field">{s.reportSent}</p>;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-base font-semibold text-muted underline-offset-4 hover:text-danger hover:underline">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 8 2a6 6 0 0 0 3.6-1.2 1 1 0 0 1 1.4.8v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a8 8 0 0 0-4 1" /></svg>
        {s.reportSeller}
      </button>
      <ConfirmDialog
        open={open}
        title={s.reportTitle}
        confirmLabel={s.reportSend}
        cancelLabel={cancel}
        danger
        pending={pending}
        error={error}
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        onConfirm={() =>
          start(async () => {
            const r = await reportSeller(sellerId, reason, note).catch(networkFail);
            if (r.ok) {
              setOpen(false);
              setSent(true);
            } else setError(errorText(errors, r.code));
          })
        }
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">{s.reportTitle}</legend>
          {REASONS.map((r) => (
            <label key={r} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-line-strong px-3 has-[:checked]:border-field has-[:checked]:bg-field-soft">
              <input type="radio" name={`${id}-reason`} value={r} checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-[var(--color-field)]" />
              <span className="text-base font-medium">{s[`report_${r}`]}</span>
            </label>
          ))}
        </fieldset>
        <label htmlFor={`${id}-note`} className="text-base font-semibold">{s.reportNote}</label>
        <Textarea id={`${id}-note`} rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </ConfirmDialog>
    </>
  );
}
