"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { VerifiedMark } from "@/components/ui/Badge";
import { errorText, fmt, type ListingStrings } from "@/i18n/listing";
import { networkFail } from "@/lib/network-fail";
import { addComment, deleteComment, loadComments } from "./actions";
import { TrashIcon } from "./Icons";
import { ReportDialog } from "./ReportDialog";
import type { CommentItem, CommentPage } from "./types";

const MAX = 500;

export function Comments({
  listingId,
  initial,
  total,
  viewerId,
  isOwner,
  canComment,
  s,
  lang,
}: {
  listingId: string;
  initial: CommentPage;
  total: number;
  viewerId: string | null;
  isOwner: boolean;
  canComment: boolean;
  s: ListingStrings;
  lang: "az" | "ru";
}) {
  const [items, setItems] = useState<CommentItem[]>(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [count, setCount] = useState(total);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const fieldId = useId();
  const errId = useId();

  const date = new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "az-AZ", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = body.trim();
    if (!text) return setError(errorText(s, "comment_empty"));
    if (text.length > MAX) return setError(errorText(s, "comment_too_long"));
    setError(null);
    startTransition(async () => {
      const r = await addComment(listingId, text).catch(networkFail);
      if (!r.ok) return setError(errorText(s, r.code));
      setItems(r.items);
      setCursor(r.nextCursor);
      setCount((c) => c + 1);
      setBody("");
    });
  }

  function remove(id: string) {
    if (!window.confirm(s.commentDeleteConfirm)) return;
    startTransition(async () => {
      const r = await deleteComment(id).catch(networkFail);
      if (!r.ok && r.code !== "comment_not_found") return setStatus(errorText(s, r.code));
      setItems((list) => list.filter((c) => c.id !== id));
      setCount((c) => Math.max(0, c - 1));
      setStatus(s.commentDeleted);
    });
  }

  function more() {
    if (!cursor) return;
    startTransition(async () => {
      const r = await loadComments(listingId, cursor).catch(networkFail);
      if (!r.ok) return setStatus(errorText(s, r.code));
      setItems((list) => [...list, ...r.items.filter((n) => !list.some((o) => o.id === n.id))]);
      setCursor(r.nextCursor);
    });
  }

  return (
    <section id="serhler" aria-labelledby="serhler-title" className="scroll-mt-28 rounded-3xl border border-line bg-white p-5 sm:p-6">
      <h2 id="serhler-title" className="text-2xl font-extrabold tracking-tight">{fmt(s.commentsCount, { n: count })}</h2>

      {!canComment ? (
        <p className="mt-4 text-muted">{s.commentsClosed}</p>
      ) : viewerId ? (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-2" noValidate>
          <label htmlFor={fieldId} className="text-[15px] font-semibold">{s.commentLabel}</label>
          <textarea
            id={fieldId}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={MAX}
            rows={3}
            placeholder={s.commentPlaceholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errId : undefined}
            className={`w-full rounded-2xl border-[1.5px] bg-white p-4 text-base leading-relaxed outline-none focus:border-field focus:ring-4 focus:ring-field/15 ${error ? "border-danger" : "border-line-strong"}`}
          />
          <div className="flex items-center gap-3">
            {error ? <p id={errId} role="alert" className="text-sm font-semibold text-danger">{error}</p> : <span className="text-[13px] text-muted">{body.length} / {MAX}</span>}
            <button type="submit" disabled={pending} className="ml-auto inline-flex h-12 items-center rounded-2xl bg-field px-5 font-bold text-white hover:bg-field-dark disabled:bg-line-strong disabled:text-muted">
              {pending ? s.commentSending : s.commentSend}
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-4 text-ink-2">
          {s.commentSignIn}{" "}
          <Link href={`/giris?next=${encodeURIComponent(`/elan/${listingId}#serhler`)}`} className="font-bold text-field underline">{s.signIn}</Link>
        </p>
      )}

      <p role="status" className="sr-only">{status}</p>
      {status && <p className="mt-3 text-sm font-semibold text-ink-2" aria-hidden="true">{status}</p>}

      {items.length === 0 ? (
        <p className="mt-5 text-muted">{s.noComments}</p>
      ) : (
        <ul className="mt-5 flex flex-col divide-y divide-line">
          {items.map((c) => {
            const mine = viewerId !== null && c.author.id === viewerId;
            const name = c.author.deleted ? s.deletedUser : c.author.name || (c.author.isSeller ? s.seller : s.user);
            return (
              <li key={c.id} className={`flex gap-3 py-4 ${c.parentId ? "pl-6 sm:pl-10" : ""}`}>
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#dce8dc] font-extrabold text-ink-2">
                  {c.author.avatarUrl ? <img src={c.author.avatarUrl} alt="" className="size-full object-cover" /> : name.charAt(0).toUpperCase()}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-bold">{name}</span>
                    {c.author.verifiedLevel >= 2 && <VerifiedMark label={s.verifiedSeller} />}
                    {c.author.isSeller && <span className="rounded-md bg-field-soft px-2 py-0.5 text-xs font-bold text-field-dark">{s.sellerTag}</span>}
                    <time dateTime={c.createdAt} className="text-[13px] text-muted">{date.format(new Date(c.createdAt))}</time>
                  </div>
                  <p className="whitespace-pre-line break-words text-base leading-relaxed">{c.body}</p>
                </div>
                {!mine && !c.author.deleted && <ReportDialog listingId={listingId} commentId={c.id} signedIn={viewerId !== null} s={s} />}
                {(mine || isOwner) && (
                  <button type="button" onClick={() => remove(c.id)} disabled={pending} aria-label={s.commentDelete} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-ground hover:text-danger">
                    <TrashIcon size={20} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {cursor && (
        <button type="button" onClick={more} disabled={pending} className="mt-2 h-12 w-full rounded-2xl border-[1.5px] border-line-strong font-bold hover:bg-ground disabled:opacity-60">
          {s.loadMore}
        </button>
      )}
    </section>
  );
}
