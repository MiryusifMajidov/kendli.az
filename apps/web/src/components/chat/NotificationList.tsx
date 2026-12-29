"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { inboxError, type InboxStrings } from "@/i18n/inbox";
import { loadNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/actions/inbox";
import { networkFail } from "@/lib/network-fail";
import { notificationHref, shortStamp, type Lang } from "./format";
import type { NotificationItem, NotificationsPage } from "./types";
import { useNow } from "./useNow";

const ICONS: Record<string, string> = {
  message: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  comment: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5",
  payment_succeeded: "M2 7h20v12H2zM2 11h20",
  promotion_expiring: "M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z",
  verification: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  price_dropped: "M12 5v14M19 12l-7 7-7-7",
  saved_search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
};
const DEFAULT_ICON = "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0";

/** Notification inbox: tap marks one read and opens the related page. */
export function NotificationList({ initial, s, lang }: { initial: NotificationsPage; s: InboxStrings; lang: Lang }) {
  const router = useRouter();
  const now = useNow();
  const [items, setItems] = useState(initial.items);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [unread, setUnread] = useState(initial.unreadCount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open(n: NotificationItem) {
    if (n.readAt) return;
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
    setUnread((u) => Math.max(0, u - 1));
    // Navigation proceeds through the link; the read mark is sent alongside.
    void markNotificationRead(n.id).catch(networkFail);
  }

  async function readAll() {
    setBusy(true);
    setError(null);
    const r = await markAllNotificationsRead().catch(networkFail);
    setBusy(false);
    if (!r.ok) {
      setError(inboxError(s, r.code));
      return;
    }
    const stamp = new Date().toISOString();
    setItems((list) => list.map((x) => (x.readAt ? x : { ...x, readAt: stamp })));
    setUnread(0);
    router.refresh();
  }

  async function more() {
    if (!cursor) return;
    setBusy(true);
    setError(null);
    const r = await loadNotifications(cursor).catch(networkFail);
    setBusy(false);
    if (!r.ok) {
      setError(inboxError(s, r.code));
      return;
    }
    setItems((list) => [...list, ...r.data.items.filter((x) => !list.some((y) => y.id === x.id))]);
    setCursor(r.data.nextCursor);
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-line bg-white px-6 py-14 text-center">
        <p className="text-lg font-bold">{s.noNotifications}</p>
        <p className="max-w-[40ch] text-base text-muted">{s.noNotificationsHint}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {unread > 0 && (
        <div className="flex justify-end">
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => void readAll()} className="min-h-11">
            {s.markAllRead}
          </Button>
        </div>
      )}
      <ul aria-label={s.notificationsLabel} className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
        {items.map((n) => {
          const isUnread = !n.readAt;
          return (
            <li key={n.id}>
              <Link
                href={notificationHref(n)}
                onClick={() => open(n)}
                className={`flex min-h-[76px] gap-3 px-4 py-3.5 outline-none transition focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-field/30 ${isUnread ? "bg-field-soft/50 hover:bg-field-soft" : "hover:bg-ground"}`}
              >
                <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full ${isUnread ? "bg-field text-white" : "bg-[#e8ede5] text-ink-2"}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[n.type] ?? DEFAULT_ICON} /></svg>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-start gap-2">
                    <span className={`flex-1 text-base ${isUnread ? "font-extrabold" : "font-semibold"}`}>
                      {isUnread && <span className="sr-only">{s.unread}: </span>}
                      {n.title}
                    </span>
                    <time dateTime={n.createdAt} className="shrink-0 text-[13px] text-muted">{shortStamp(n.createdAt, now, s, lang)}</time>
                  </span>
                  {n.body && <span className="line-clamp-2 text-[15px] text-ink-2">{n.body}</span>}
                </span>
                {isUnread && <span aria-hidden="true" className="mt-2 size-2.5 shrink-0 rounded-full bg-field" />}
              </Link>
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="text-center text-sm font-semibold text-danger">{error}</p>}
      {cursor && (
        <div className="flex justify-center">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void more()}>{s.loadMore}</Button>
        </div>
      )}
    </div>
  );
}
