/** Date and preview helpers shared by inbox client components. Times always show in Baku time so server and browser agree. */
import type { InboxStrings } from "@/i18n/inbox";
import type { ChatMessage, MessageType, NotificationItem } from "./types";

export type Lang = "az" | "ru";
const TZ = "Asia/Baku";
const locale = (lang: Lang) => (lang === "ru" ? "ru-RU" : "az-AZ");

/** YYYY-MM-DD in Baku time, used to group messages by day. */
export function dayKey(iso: string | number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

export function clock(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

function dateLabel(iso: string, lang: Lang, withYear: boolean): string {
  return new Intl.DateTimeFormat(locale(lang), {
    timeZone: TZ, day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}),
  }).format(new Date(iso));
}

/** "Bu gün" / "Dünən" / "12 dekabr" — for day separators in a thread. */
export function dayLabel(iso: string, now: number | null, s: InboxStrings, lang: Lang): string {
  if (now === null) return dateLabel(iso, lang, false);
  const k = dayKey(iso);
  if (k === dayKey(now)) return s.today;
  if (k === dayKey(now - 86_400_000)) return s.yesterday;
  return dateLabel(iso, lang, k.slice(0, 4) !== dayKey(now).slice(0, 4));
}

/** Short stamp for list rows: time today, "Dünən", otherwise the date. */
export function shortStamp(iso: string, now: number | null, s: InboxStrings, lang: Lang): string {
  if (now === null) return new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(iso));
  const k = dayKey(iso);
  if (k === dayKey(now)) return clock(iso, lang);
  if (k === dayKey(now - 86_400_000)) return s.yesterday;
  return new Intl.DateTimeFormat(locale(lang), { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(iso));
}

export function previewOf(type: MessageType, body: string | null, s: InboxStrings): string {
  if (type === "voice") return s.voiceMessage;
  if (type === "image") return s.photo;
  return (body ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}

/** The API sends previews built in Azerbaijani; translate the two fixed ones. */
export function localizePreview(preview: string | null, s: InboxStrings): string {
  if (preview === "Səsli mesaj") return s.voiceMessage;
  if (preview === "Şəkil") return s.photo;
  return preview ?? "";
}

export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Ascending by time, unique by id. */
export function mergeMessages(a: ChatMessage[], b: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const m of [...a, ...b]) byId.set(m.id, { ...byId.get(m.id), ...m });
  return [...byId.values()].sort((x, y) => (x.createdAt === y.createdAt ? (x.id < y.id ? -1 : 1) : x.createdAt < y.createdAt ? -1 : 1));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (v: string | undefined) => (v && UUID.test(v) ? v : null);

/** Where a notification leads when tapped. */
export function notificationHref(n: NotificationItem): string {
  const d = n.data ?? {};
  const listingId = id(d.listingId);
  switch (n.type) {
    case "message": {
      const conv = id(d.conversationId);
      return conv ? `/gelenler/${conv}` : "/gelenler";
    }
    case "comment":
      return listingId ? `/elan/${listingId}#serhler` : "/kabinet";
    case "payment_succeeded":
    case "promotion_expiring":
      return "/kabinet";
    case "verification":
      return "/tesdiq";
    case "saved_search": {
      const first = id(d.listingIds?.split(",")[0]);
      return d.listingIds && !d.listingIds.includes(",") && first ? `/elan/${first}` : "/elanlar";
    }
    default:
      return listingId ? `/elan/${listingId}` : "/kabinet";
  }
}
