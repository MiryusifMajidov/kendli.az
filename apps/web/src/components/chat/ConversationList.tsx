"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatAzn } from "@sifte/shared";
import { VerifiedMark } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import type { InboxStrings } from "@/i18n/inbox";
import { loadConversations } from "@/lib/actions/inbox";
import { networkFail } from "@/lib/network-fail";
import { POLL_MS, useChatSocket } from "./ChatSocket";
import { localizePreview, previewOf, shortStamp, type Lang } from "./format";
import type { ConversationSummary } from "./types";
import { useNow } from "./useNow";

/** The id in /gelenler/<id>, or null on the list page. */
export function activeConversationId(pathname: string | null): string | null {
  const m = pathname?.match(/^\/gelenler\/([0-9a-f-]{36})(?:\/|$)/i);
  return m ? m[1] : null;
}

/** Left pane: conversations, kept current by socket events (or polling when the socket is down). */
export function ConversationList({ initial, s, lang }: { initial: ConversationSummary[]; s: InboxStrings; lang: Lang }) {
  const { live, userId, subscribe } = useChatSocket();
  const pathname = usePathname();
  const activeId = activeConversationId(pathname);
  const now = useNow();
  const [items, setItems] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (prevInitial !== initial) {
    // A server refresh brought a newer list.
    setPrevInitial(initial);
    setItems(initial);
  }

  const knownIds = useRef(new Set<string>());
  useEffect(() => {
    knownIds.current = new Set(items.map((c) => c.id));
  }, [items]);

  useEffect(() => {
    return subscribe({
      message(m) {
        if (!knownIds.current.has(m.conversationId)) {
          // A brand-new conversation: fetch the list to get its listing and party.
          void loadConversations().catch(networkFail).then((r) => r.ok && setItems(r.data));
          return;
        }
        setItems((prev) => {
          const found = prev.find((c) => c.id === m.conversationId);
          if (!found) return prev;
          const incoming = m.senderId !== userId;
          const isOpen = m.conversationId === activeConversationId(window.location.pathname);
          const updated: ConversationSummary = {
            ...found,
            lastMessage: previewOf(m.type, m.body, s),
            updatedAt: m.createdAt,
            unreadCount: incoming && !isOpen ? found.unreadCount + 1 : found.unreadCount,
          };
          return [updated, ...prev.filter((c) => c.id !== m.conversationId)];
        });
      },
      read(e) {
        setItems((prev) => prev.map((c) => (c.id === e.conversationId && c.id === activeConversationId(window.location.pathname) ? { ...c, unreadCount: 0 } : c)));
      },
      resync() {
        void loadConversations().catch(networkFail).then((r) => r.ok && setItems(r.data));
      },
    });
  }, [subscribe, userId, s]);

  useEffect(() => {
    if (live) return;
    const t = setInterval(() => void loadConversations().catch(networkFail).then((r) => r.ok && setItems(r.data)), POLL_MS);
    return () => clearInterval(t);
  }, [live]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <p className="text-lg font-bold">{s.noConversations}</p>
        <p className="max-w-[36ch] text-base text-muted">{s.noConversationsHint}</p>
        <ButtonLink href="/elanlar" className="mt-2">{s.browseListings}</ButtonLink>
      </div>
    );
  }

  return (
    <ul aria-label={s.conversationsLabel} className="divide-y divide-line">
      {items.map((c) => {
        const active = c.id === activeId;
        const unread = active ? 0 : c.unreadCount;
        const name = c.otherParty.deleted ? s.deletedUser : c.otherParty.name || s.unknownUser;
        return (
          <li key={c.id}>
            <Link
              href={`/gelenler/${c.id}`}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[88px] gap-3 px-4 py-3 outline-none transition focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-field/30 ${active ? "bg-field-soft" : "hover:bg-ground"}`}
            >
              <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-line">
                {c.listing.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.listing.photoUrl} alt="" className="size-full object-cover" loading="lazy" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-center gap-2">
                  <span className={`truncate text-base ${unread ? "font-extrabold" : "font-bold"}`}>{name}</span>
                  {c.otherParty.verifiedLevel >= 2 && <VerifiedMark label={s.verified} />}
                  <span className="ml-auto shrink-0 text-[13px] text-muted">{shortStamp(c.updatedAt, now, s, lang)}</span>
                </span>
                <span className="truncate text-[14px] text-ink-2">
                  {c.listing.title}
                  {c.listing.priceTotalQ != null && <span className="font-semibold text-ink"> · {formatAzn(c.listing.priceTotalQ)}</span>}
                </span>
                <span className="flex items-center gap-2">
                  <span className={`truncate text-[15px] ${unread ? "font-semibold text-ink" : "text-muted"}`}>{localizePreview(c.lastMessage, s)}</span>
                  {unread > 0 && (
                    <span className="ml-auto grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-field px-1.5 text-[12px] font-extrabold text-white">
                      <span aria-hidden="true">{unread > 99 ? "99+" : unread}</span>
                      <span className="sr-only">{`${unread} ${s.unreadLabel}`}</span>
                    </span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Two panes on wide screens; on phones the list and the open thread take turns. */
export function InboxPanes({ list, children }: { list: React.ReactNode; children: React.ReactNode }) {
  const threadOpen = activeConversationId(usePathname()) !== null;
  return (
    <div className="grid overflow-hidden rounded-[var(--radius-card)] border border-line bg-white lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className={`min-h-0 border-line lg:block lg:h-[calc(100dvh-260px)] lg:min-h-[520px] lg:overflow-y-auto lg:border-r ${threadOpen ? "hidden" : "block"}`}>
        {list}
      </div>
      <div className={`min-w-0 ${threadOpen ? "block" : "hidden lg:block"}`}>{children}</div>
    </div>
  );
}
