"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { inboxError, type InboxStrings } from "@/i18n/inbox";
import { blockUser, reportTarget } from "@/lib/actions/inbox";
import { networkFail } from "@/lib/network-fail";

type Reason = "fraud" | "offensive" | "fake" | "other";

/** "⋯" menu in the thread header: report, block or unblock the other person. */
export function ThreadMenu({ s, otherUserId, blocked, onBlocked, onUnblock }: {
  s: InboxStrings;
  otherUserId: string;
  blocked: boolean;
  onBlocked: () => void;
  onUnblock: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<"report" | "block" | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-semibold hover:bg-ground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-field/25";

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-label={s.menu}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className="grid size-12 place-items-center rounded-full border border-line bg-white hover:bg-ground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-field/25"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 top-14 z-20 w-60 rounded-2xl border border-line bg-white p-1.5 shadow-lg">
          <button type="button" className={item} onClick={() => { setOpen(false); setDialog("report"); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7" /></svg>
            {s.report}
          </button>
          <button type="button" className={`${item} ${blocked ? "" : "text-danger"}`} onClick={() => { setOpen(false); if (blocked) onUnblock(); else setDialog("block"); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="m4.9 4.9 14.2 14.2" /></svg>
            {blocked ? s.unblock : s.block}
          </button>
        </div>
      )}
      {dialog === "report" && <ReportDialog s={s} userId={otherUserId} onClose={() => setDialog(null)} />}
      {dialog === "block" && (
        <BlockDialog
          s={s}
          userId={otherUserId}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            onBlocked();
          }}
        />
      )}
    </div>
  );
}

/** Native modal dialog: focus trap, Escape and backdrop come from the browser. */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(440px,calc(100vw-24px))] rounded-[var(--radius-card)] border border-line bg-white p-0 text-ink backdrop:bg-black/40"
    >
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <h2 id={titleId} className="text-xl font-extrabold">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

function ReportDialog({ s, userId, onClose }: { s: InboxStrings; userId: string; onClose: () => void }) {
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const noteId = useId();
  const reasons: { value: Reason; label: string }[] = [
    { value: "fraud", label: s.reasonFraud },
    { value: "offensive", label: s.reasonOffensive },
    { value: "fake", label: s.reasonFake },
    { value: "other", label: s.reasonOther },
  ];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason) {
      setError(s.chooseReason);
      return;
    }
    setBusy(true);
    setError(null);
    const r = await reportTarget("user", userId, reason, note).catch(networkFail);
    setBusy(false);
    if (r.ok || r.code === "already_reported") setDone(true);
    else setError(inboxError(s, r.code));
  }

  if (done) {
    return (
      <Modal title={s.reportTitle} onClose={onClose}>
        <p role="status" className="text-base">{s.reportDone}</p>
        <Button type="button" onClick={onClose}>{s.close}</Button>
      </Modal>
    );
  }

  return (
    <Modal title={s.reportTitle} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-base text-ink-2">{s.reportIntro}</legend>
          {reasons.map((r) => (
            <label key={r.value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] px-4 py-2 text-base font-semibold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-field/25 ${reason === r.value ? "border-field bg-field-soft" : "border-line-strong"}`}>
              <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="size-5 accent-[var(--color-field)]" />
              {r.label}
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-2">
          <label htmlFor={noteId} className="text-[15px] font-semibold">{s.reportNote}</label>
          <textarea id={noteId} value={note} maxLength={500} rows={3} onChange={(e) => setNote(e.target.value)} className="w-full rounded-2xl border-[1.5px] border-line-strong p-3 text-base outline-none focus:border-field focus:ring-4 focus:ring-field/15" />
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>{s.cancel}</Button>
          <Button type="submit" disabled={busy}>{s.reportSend}</Button>
        </div>
      </form>
    </Modal>
  );
}

function BlockDialog({ s, userId, onClose, onDone }: { s: InboxStrings; userId: string; onClose: () => void; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={s.blockTitle} onClose={onClose}>
      <p className="text-base text-ink-2">{s.blockText}</p>
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose}>{s.cancel}</Button>
        <Button
          type="button"
          variant="danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await blockUser(userId).catch(networkFail);
            setBusy(false);
            if (r.ok) onDone();
            else setError(inboxError(s, r.code));
          }}
        >
          {s.blockConfirm}
        </Button>
      </div>
    </Modal>
  );
}
