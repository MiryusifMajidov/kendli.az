"use client";

import Link from "next/link";
import { useId, useRef, useState, useTransition } from "react";
import { errorText, type ListingStrings } from "@/i18n/listing";
import { networkFail } from "@/lib/network-fail";
import { reportTarget } from "./actions";
import { FlagIcon } from "./Icons";
import { REPORT_REASONS, type ReportReason } from "./types";

const COMMENT_REASONS = ["fraud", "offensive", "other"] as const satisfies readonly ReportReason[];

/** "Şikayət et" button for a listing, or for one of its comments, that opens a native modal with the reasons. */
export function ReportDialog({ listingId, commentId, signedIn, s }: { listingId: string; commentId?: string; signedIn: boolean; s: ListingStrings }) {
  const reasons = commentId ? COMMENT_REASONS : REPORT_REASONS;
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const titleId = useId();
  const noteId = useId();
  const errId = useId();

  function open() {
    setError(null);
    ref.current?.showModal();
  }
  function close() {
    ref.current?.close();
  }

  /** The shared texts for these two codes speak of a listing. */
  function message(code: string) {
    if (commentId && code === "already_reported") return s.reportCommentAlready;
    if (commentId && code === "cannot_report_self") return s.reportCommentSelf;
    return errorText(s, code);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) return setError(errorText(s, "reason_required"));
    setError(null);
    startTransition(async () => {
      const r = await reportTarget(commentId ? "comment" : "listing", commentId ?? listingId, reason, note).catch(networkFail);
      if (r.ok || r.code === "already_reported") {
        setDone(true);
        if (!r.ok) setError(message(r.code));
      } else setError(message(r.code));
    });
  }

  return (
    <>
      {commentId ? (
        <button type="button" onClick={open} aria-label={s.reportComment} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-ground hover:text-danger">
          <FlagIcon size={18} />
        </button>
      ) : (
        <button type="button" onClick={open} className="inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-muted underline-offset-4 hover:text-danger hover:underline">
          <FlagIcon size={18} />
          {s.report}
        </button>
      )}
      <dialog ref={ref} aria-labelledby={titleId} className="m-auto w-[min(92vw,480px)] rounded-3xl border border-line bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/50">
        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <h2 id={titleId} className="text-2xl font-extrabold tracking-tight">{commentId ? s.reportComment : s.reportTitle}</h2>
          {!signedIn ? (
            <>
              <p className="text-ink-2">{s.reportSignIn}</p>
              <div className="flex gap-2">
                <Link href={`/giris?next=${encodeURIComponent(`/elan/${listingId}`)}`} className="inline-flex h-12 flex-1 items-center justify-center rounded-2xl bg-field px-5 font-bold text-white hover:bg-field-dark">{s.signIn}</Link>
                <button type="button" onClick={close} className="h-12 flex-1 rounded-2xl border-[1.5px] border-line-strong font-bold hover:bg-ground">{s.close}</button>
              </div>
            </>
          ) : done ? (
            <>
              <p role="status" className="text-lg font-semibold text-field-dark">{error ?? s.reportThanks}</p>
              <button type="button" onClick={close} className="h-12 rounded-2xl border-[1.5px] border-line-strong font-bold hover:bg-ground">{s.close}</button>
            </>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
              <fieldset className="flex flex-col gap-2" aria-describedby={error ? errId : undefined}>
                <legend className="mb-2 text-ink-2">{s.reportIntro}</legend>
                {reasons.map((r) => (
                  <label key={r} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-line-strong px-4 text-base font-semibold has-[:checked]:border-field has-[:checked]:bg-field-soft">
                    <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-[#0f4a35]" />
                    {s[`reason_${r}`]}
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-col gap-2">
                <label htmlFor={noteId} className="text-[15px] font-semibold">{s.reportNote}</label>
                <textarea id={noteId} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} className="w-full rounded-2xl border-[1.5px] border-line-strong p-4 text-base outline-none focus:border-field focus:ring-4 focus:ring-field/15" />
              </div>
              {error && <p id={errId} role="alert" className="text-sm font-semibold text-danger">{error}</p>}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <button type="button" onClick={close} className="h-12 flex-1 rounded-2xl border-[1.5px] border-line-strong font-bold hover:bg-ground">{s.close}</button>
                <button type="submit" disabled={pending} className="h-12 flex-1 rounded-2xl bg-danger px-5 font-bold text-white hover:opacity-90 disabled:opacity-60">
                  {pending ? s.reportSending : s.reportSend}
                </button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
