"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatAzn } from "@sifte/shared";
import { VerifiedMark } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { inboxError, type InboxStrings } from "@/i18n/inbox";
import { loadMessages, markConversationRead, sendTextMessage, sendVoiceMessage, unblockUser } from "@/lib/actions/inbox";
import { networkFail } from "@/lib/network-fail";
import { CallButton } from "./CallButton";
import { POLL_MS, useChatSocket } from "./ChatSocket";
import { Composer } from "./Composer";
import { clock, dayKey, dayLabel, mergeMessages, type Lang } from "./format";
import { ThreadMenu } from "./ThreadMenu";
import type { ChatMessage, ConversationSummary, MessagesPage, PendingMessage } from "./types";
import { useNow } from "./useNow";
import { VoicePlayer } from "./VoicePlayer";

let tempSeq = 0;
const nextTempId = () => `p-${++tempSeq}`;

/** One conversation: header, safety tip, messages (newest at the bottom) and the composer. */
export function Thread({ conversation, initialPage, s, lang }: {
  conversation: ConversationSummary;
  initialPage: MessagesPage;
  s: InboxStrings;
  lang: Lang;
}) {
  const { live, status, userId, subscribe } = useChatSocket();
  const router = useRouter();
  const now = useNow();
  const convId = conversation.id;
  const other = conversation.otherParty;
  const otherName = other.deleted ? s.deletedUser : other.name || s.unknownUser;

  const [messages, setMessages] = useState<ChatMessage[]>(() => mergeMessages([], initialPage.items));
  const [cursor, setCursor] = useState(initialPage.nextCursor);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [blocked, setBlocked] = useState(conversation.blockedByMe);
  /** The API refused a message because of a block, without saying whose. */
  const [refused, setRefused] = useState(false);
  const [unblocking, setUnblocking] = useState(false);
  const [unblockError, setUnblockError] = useState<string | null>(null);

  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const prependAnchor = useRef<number | null>(null);
  const readInFlight = useRef(false);

  // ---- read receipts -------------------------------------------------------------------------
  const readAgain = useRef(false);
  const markRead = useCallback(() => {
    function send() {
      if (document.visibilityState !== "visible") return;
      if (readInFlight.current) {
        // A message arrived while the previous mark was on its way; mark again once it returns.
        readAgain.current = true;
        return;
      }
      readInFlight.current = true;
      readAgain.current = false;
      void markConversationRead(convId).catch(networkFail).then((r) => {
        readInFlight.current = false;
        if (r.ok) {
          const readAt = r.data.readAt;
          // Only messages the server could have marked: those created up to its readAt.
          setMessages((prev) => prev.map((m) => (m.senderId !== userId && !m.readAt && m.createdAt <= readAt ? { ...m, readAt } : m)));
          // Header and tab counters are server-rendered.
          if (r.data.updated > 0) router.refresh();
        }
        if (readAgain.current) send();
      });
    }
    send();
  }, [convId, userId, router]);

  const lastUnreadIncoming = messages.findLast((m) => m.senderId !== userId && !m.readAt)?.id;
  useEffect(() => {
    if (lastUnreadIncoming) markRead();
  }, [lastUnreadIncoming, markRead]);

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && markRead();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [markRead]);

  // ---- realtime + polling fallback -----------------------------------------------------------
  useEffect(() => {
    return subscribe({
      message(m) {
        if (m.conversationId !== convId) return;
        setMessages((prev) => mergeMessages(prev, [m]));
      },
      read(e) {
        if (e.conversationId !== convId) return;
        setMessages((prev) => prev.map((m) => (m.readAt || m.createdAt > e.readAt || m.senderId === e.readerId ? m : { ...m, readAt: e.readAt })));
      },
      resync() {
        void loadMessages(convId).catch(networkFail).then((r) => r.ok && setMessages((prev) => mergeMessages(prev, r.data.items)));
      },
    });
  }, [subscribe, convId]);

  useEffect(() => {
    if (live) return;
    const t = setInterval(() => {
      void loadMessages(convId).catch(networkFail).then((r) => r.ok && setMessages((prev) => mergeMessages(prev, r.data.items)));
    }, POLL_MS);
    return () => clearInterval(t);
  }, [live, convId]);

  // ---- scrolling -----------------------------------------------------------------------------
  const lastId = messages.at(-1)?.id;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (prependAnchor.current !== null) {
      // Older messages were added above: keep the view where it was.
      el.scrollTop = el.scrollHeight - prependAnchor.current;
      prependAnchor.current = null;
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, lastId, pending.length]);

  const loadOlder = useCallback(async () => {
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    setOlderError(null);
    const r = await loadMessages(convId, cursor).catch(networkFail);
    setLoadingOlder(false);
    if (!r.ok) {
      setOlderError(inboxError(s, r.code));
      return;
    }
    const el = scroller.current;
    prependAnchor.current = el ? el.scrollHeight - el.scrollTop : null;
    setCursor(r.data.nextCursor);
    setMessages((prev) => mergeMessages(r.data.items, prev));
  }, [cursor, loadingOlder, convId, s]);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 120 && cursor && !loadingOlder && !olderError) void loadOlder();
  }

  // ---- sending -------------------------------------------------------------------------------
  const failCode = (code: string) => {
    if (code === "blocked") setRefused(true);
    return inboxError(s, code);
  };

  async function sendText(text: string): Promise<string | null> {
    const tempId = nextTempId();
    stickToBottom.current = true;
    setPending((p) => [...p, { tempId, body: text, failed: false }]);
    const r = await sendTextMessage(convId, text).catch(networkFail);
    if (r.ok) {
      setPending((p) => p.filter((x) => x.tempId !== tempId));
      setMessages((prev) => mergeMessages(prev, [r.data]));
      return null;
    }
    setPending((p) => p.map((x) => (x.tempId === tempId ? { ...x, failed: true } : x)));
    return failCode(r.code);
  }

  async function retry(p: PendingMessage) {
    setPending((list) => list.filter((x) => x.tempId !== p.tempId));
    await sendText(p.body);
  }

  async function sendVoice(audio: Blob, durationS: number): Promise<string | null> {
    const ext = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
    const fd = new FormData();
    fd.append("conversationId", convId);
    fd.append("durationS", String(durationS));
    fd.append("audio", new File([audio], `voice.${ext}`, { type: audio.type }));
    stickToBottom.current = true;
    try {
      const r = await sendVoiceMessage(fd);
      if (r.ok) {
        setMessages((prev) => mergeMessages(prev, [r.data]));
        return null;
      }
      return failCode(r.code);
    } catch {
      // The request itself failed (offline, or the body was larger than the action limit).
      return inboxError(s, "network");
    }
  }

  async function unblock() {
    setUnblocking(true);
    setUnblockError(null);
    const r = await unblockUser(other.id).catch(networkFail);
    setUnblocking(false);
    if (!r.ok) {
      setUnblockError(inboxError(s, r.code));
      return;
    }
    setBlocked(false);
    setRefused(false);
    router.refresh();
  }

  // ---- render --------------------------------------------------------------------------------
  const lastMine = [...messages].reverse().find((m) => m.senderId === userId);
  const disabled = blocked || refused || other.deleted;

  return (
    <section aria-label={otherName} className="flex h-[calc(100dvh-300px)] min-h-[440px] flex-col lg:h-[calc(100dvh-260px)] lg:min-h-[520px]">
      <header className="flex items-center gap-2 border-b border-line px-2 py-2 sm:px-4">
        <Link href="/gelenler" aria-label={s.back} className="grid size-12 shrink-0 place-items-center rounded-full hover:bg-ground lg:hidden">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </Link>
        <span aria-hidden="true" className="hidden size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#dce8dc] text-base font-extrabold sm:grid">
          {other.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={other.avatarUrl} alt="" className="size-full object-cover" />
          ) : (
            otherName.slice(0, 1).toUpperCase()
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-[17px] font-extrabold">
            <span className="truncate">{otherName}</span>
            {other.verifiedLevel >= 2 && <VerifiedMark label={s.verified} />}
          </p>
          {/* Connection state of this page, not the other person's presence: warn only when updates are delayed. */}
          {status === "down" && (
            <p className="truncate text-[13px] font-semibold text-[#8a5a00]" title={s.offlineHint}>
              <span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full bg-wheat" />
              {s.offline}
              <span className="sr-only">. {s.offlineHint}</span>
            </p>
          )}
        </div>
        {other.canCall && <CallButton listingId={conversation.listing.id} otherUserId={other.id} s={s} lang={lang} />}
        {!other.deleted && <ThreadMenu s={s} otherUserId={other.id} blocked={blocked} onBlocked={() => setBlocked(true)} onUnblock={() => void unblock()} />}
      </header>

      <Link
        href={`/elan/${conversation.listing.id}`}
        aria-label={`${s.openListing}: ${conversation.listing.title}`}
        className="mx-3 mt-3 flex items-center gap-3 rounded-2xl border border-line bg-ground p-2 pr-4 hover:border-line-strong sm:mx-4"
      >
        <span className="size-12 shrink-0 overflow-hidden rounded-xl bg-line">
          {conversation.listing.photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={conversation.listing.photoUrl} alt="" className="size-full object-cover" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-bold">{conversation.listing.title}</span>
          {conversation.listing.priceTotalQ != null && <span className="block text-[15px] font-extrabold text-field">{formatAzn(conversation.listing.priceTotalQ)}</span>}
        </span>
        <span className="hidden shrink-0 text-sm font-bold text-field sm:inline">{s.openListing} →</span>
      </Link>

      <div
        ref={scroller}
        onScroll={onScroll}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        tabIndex={0}
        aria-label={s.tabMessages}
        className="flex-1 overflow-y-auto px-3 py-3 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-field/25 sm:px-4"
      >
        <p className="mx-auto mb-4 flex max-w-[520px] gap-2.5 rounded-2xl border border-[#f3dfb0] bg-[#fff8e6] px-4 py-3 text-[14px] leading-snug text-[#5c4300]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
          <span><strong className="font-bold">{s.safetyTitle}:</strong> {s.safetyText}</span>
        </p>

        {cursor && (
          <div className="mb-3 flex justify-center">
            <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="h-11 rounded-full border border-line bg-white px-4 text-sm font-bold text-ink-2 hover:bg-ground">
              {loadingOlder ? s.loadingOlder : s.loadOlder}
            </button>
          </div>
        )}
        {olderError && <p role="alert" className="mb-3 text-center text-sm font-semibold text-danger">{olderError}</p>}

        {messages.length === 0 && pending.length === 0 && <p className="py-10 text-center text-base text-muted">{s.noMessagesYet}</p>}

        <ol className="flex flex-col gap-1.5">
          {messages.map((m, i) => {
            const mine = m.senderId === userId;
            const newDay = i === 0 || dayKey(messages[i - 1].createdAt) !== dayKey(m.createdAt);
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <li className="my-3 flex justify-center">
                    <span className="rounded-full bg-[#e8ede5] px-3 py-1 text-[13px] font-semibold text-ink-2">{dayLabel(m.createdAt, now, s, lang)}</span>
                  </li>
                )}
                <li className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                  <Bubble m={m} mine={mine} s={s} lang={lang} />
                  {m.id === lastMine?.id && (
                    <span className="mt-0.5 px-1 text-[13px] text-muted">{m.readAt ? s.read : s.sent}</span>
                  )}
                </li>
              </Fragment>
            );
          })}
          {pending.map((p) => (
            <li key={p.tempId} className="flex flex-col items-end">
              <div className={`max-w-[min(80%,520px)] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md px-4 py-2.5 text-base leading-snug text-white ${p.failed ? "bg-danger" : "bg-field"}`}>{p.body}</div>
              <span className="mt-0.5 flex items-center gap-2 px-1 text-[13px] text-muted">
                {p.failed ? (
                  <>
                    <span className="font-semibold text-danger">{s.failed}</span>
                    <button type="button" onClick={() => void retry(p)} className="min-h-11 rounded-lg px-2 font-bold text-field underline underline-offset-2">{s.retrySend}</button>
                  </>
                ) : (
                  s.sending
                )}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {disabled ? (
        <div className="flex flex-col items-center gap-3 border-t border-line bg-ground px-4 py-4 text-center text-base font-semibold text-ink-2">
          <p role="status">{other.deleted ? inboxError(s, "user_unavailable") : blocked ? s.blocked : inboxError(s, "blocked")}</p>
          {blocked && !other.deleted && (
            <Button type="button" variant="secondary" disabled={unblocking} aria-busy={unblocking || undefined} onClick={() => void unblock()}>
              {unblocking ? s.unblocking : s.unblock}
            </Button>
          )}
          {unblockError && <p role="alert" className="text-sm text-danger">{unblockError}</p>}
        </div>
      ) : (
        <Composer s={s} isSeller={conversation.isSeller} disabled={disabled} onSendText={sendText} onSendVoice={sendVoice} />
      )}
    </section>
  );
}

function Bubble({ m, mine, s, lang }: { m: ChatMessage; mine: boolean; s: InboxStrings; lang: Lang }) {
  const shape = mine ? "rounded-[20px] rounded-br-md bg-field text-white" : "rounded-[20px] rounded-bl-md border border-line bg-white text-ink";
  const time = <time dateTime={m.createdAt} className={`ml-2 inline-block translate-y-0.5 text-[12px] ${mine ? "text-white/90" : "text-muted"}`}>{clock(m.createdAt, lang)}</time>;
  const who = <span className="sr-only">{mine ? `${s.you}: ` : ""}</span>;

  if (m.type === "voice" && m.mediaUrl) {
    return (
      <div className={`flex items-center gap-2 px-2 py-2 ${shape}`}>
        {who}
        <VoicePlayer src={m.mediaUrl} durationS={m.durationS ?? 0} mine={mine} s={s} />
        {time}
      </div>
    );
  }
  if (m.type === "image" && m.mediaUrl) {
    return (
      <div className={`overflow-hidden p-1 ${shape}`}>
        {who}
        <a href={m.mediaUrl} target="_blank" rel="noopener noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.mediaUrl} alt={s.imageAlt} loading="lazy" className="max-h-72 w-auto max-w-[min(70vw,360px)] rounded-2xl object-cover" />
        </a>
        <div className="px-2 pb-1 text-right">{time}</div>
      </div>
    );
  }
  return (
    <div className={`max-w-[min(80%,520px)] whitespace-pre-wrap break-words px-4 py-2.5 text-base leading-snug ${shape}`}>
      {who}
      {m.body}
      {time}
    </div>
  );
}
