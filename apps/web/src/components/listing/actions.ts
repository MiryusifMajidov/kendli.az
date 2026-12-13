"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { getSession } from "@/lib/server/session";
import { REPORT_REASONS, type CommentPage, type Engagement, type ListingFull, type Result, type SearchPage } from "./types";
import { UUID_RE } from "./format";

const CATEGORIES = new Set(["land", "machinery", "market", "service"]);
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|python|curl|wget/i;

function fail(e: unknown): { ok: false; code: string } {
  if (e instanceof ServerApiError) {
    if (e.status === 401) return { ok: false, code: "auth" };
    // The global throttler answers 429 without a code.
    if (e.status === 429 && e.code === "unknown") return { ok: false, code: "rate_limited" };
    return { ok: false, code: e.code };
  }
  return { ok: false, code: "network" };
}

/** The API rate-limits anonymous visitors per IP, so pass on the visitor's address and browser, not ours. */
async function visitorHeaders(): Promise<Record<string, string>> {
  const h = await headers();
  const out: Record<string, string> = {};
  const ip = h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || h.get("x-real-ip") || "";
  if (ip) out["x-forwarded-for"] = ip;
  const ua = h.get("user-agent");
  if (ua) out["user-agent"] = ua.slice(0, 256);
  return out;
}

/** Counts a view when a listing is actually shown in a browser. Crawlers are skipped. */
export async function recordView(listingId: string): Promise<void> {
  if (!UUID_RE.test(listingId)) return;
  const vh = await visitorHeaders();
  if (!vh["user-agent"] || BOT_UA.test(vh["user-agent"])) return;
  await serverApi(`/listings/${listingId}/events`, { method: "POST", body: JSON.stringify({ type: "view" }), headers: vh }).catch(() => undefined);
}

export async function recordEvent(listingId: string, type: "share" | "message_start"): Promise<void> {
  if (!UUID_RE.test(listingId) || (type !== "share" && type !== "message_start")) return;
  await serverApi(`/listings/${listingId}/events`, { method: "POST", body: JSON.stringify({ type }), headers: await visitorHeaders() }).catch(() => undefined);
}

export interface FeedExtras {
  engagement: Engagement | null;
  seller: ListingFull["seller"] | null;
  lang: string | null;
  typeName: { az: string; ru: string } | null;
  /** Sharper first photo for the tall feed card. */
  photo960: string | null;
}

/** Seller and counters for one feed card (search results carry neither). */
export async function loadFeedExtras(listingId: string): Promise<FeedExtras> {
  if (!UUID_RE.test(listingId)) return { engagement: null, seller: null, lang: null, typeName: null, photo960: null };
  const [engagement, full] = await Promise.all([
    serverApi<Engagement>(`/listings/${listingId}/engagement`).catch(() => null),
    serverApi<ListingFull>(`/listings/${listingId}/full`).catch(() => null),
  ]);
  return {
    engagement,
    seller: full?.seller ?? null,
    lang: full?.listing.lang ?? null,
    typeName: full?.type ? { az: full.otherText || full.type.nameAz, ru: full.otherText || full.type.nameRu } : null,
    photo960: full?.photos[0]?.urls[960] ?? null,
  };
}

export async function loadFeedPage(category: string | null, page: number): Promise<SearchPage | null> {
  if (!Number.isInteger(page) || page < 1 || page > 50) return null;
  const qs = new URLSearchParams({ limit: "20", page: String(page) });
  if (category && CATEGORIES.has(category)) qs.set("category", category);
  return serverApi<SearchPage>(`/search/listings?${qs}`, { auth: false }).catch(() => null);
}

export async function setReaction(listingId: string, kind: "like" | "save", on: boolean): Promise<Result> {
  if (!UUID_RE.test(listingId) || (kind !== "like" && kind !== "save")) return { ok: false, code: "unknown" };
  if (!(await getSession())) return { ok: false, code: "auth" };
  try {
    await serverApi(`/listings/${listingId}/${kind}`, { method: on ? "PUT" : "DELETE" });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function translateListing(listingId: string, target: "az" | "ru"): Promise<Result<{ title?: string; text: string }>> {
  if (!UUID_RE.test(listingId) || (target !== "az" && target !== "ru")) return { ok: false, code: "unknown" };
  try {
    const r = await serverApi<{ title?: string; text: string }>("/translate", {
      method: "POST",
      body: JSON.stringify({ kind: "listing", id: listingId, target }),
      headers: await visitorHeaders(),
    });
    return { ok: true, title: r.title, text: r.text };
  } catch (e) {
    return fail(e);
  }
}

/** Seller phone, revealed only on an explicit tap. */
export async function revealContact(listingId: string, channel: "phone" | "whatsapp"): Promise<Result<{ phone: string; whatsappUrl: string }>> {
  if (!UUID_RE.test(listingId) || (channel !== "phone" && channel !== "whatsapp")) return { ok: false, code: "unknown" };
  try {
    const r = await serverApi<{ phone: string; whatsappUrl: string }>(`/listings/${listingId}/contact`, {
      method: "POST",
      body: JSON.stringify({ channel }),
      headers: await visitorHeaders(),
    });
    if (typeof r?.phone !== "string" || !/^\+?\d{7,15}$/.test(r.phone)) return { ok: false, code: "unavailable" };
    return { ok: true, phone: r.phone, whatsappUrl: `https://wa.me/${r.phone.replace("+", "")}` };
  } catch (e) {
    // An unknown route (no API code) means this API version does not offer phone reveal yet.
    if (e instanceof ServerApiError && e.status === 404 && e.code === "unknown") return { ok: false, code: "unavailable" };
    return fail(e);
  }
}

export async function loadComments(listingId: string, cursor: string | null): Promise<Result<CommentPage>> {
  if (!UUID_RE.test(listingId) || (cursor !== null && (typeof cursor !== "string" || cursor.length > 200))) return { ok: false, code: "unknown" };
  const qs = new URLSearchParams({ limit: "20" });
  if (cursor) qs.set("cursor", cursor);
  try {
    const page = await serverApi<CommentPage>(`/listings/${listingId}/comments?${qs}`, { auth: false });
    return { ok: true, ...page };
  } catch (e) {
    return fail(e);
  }
}

/** Posts a comment and returns the refreshed first page so the author sees it in place. */
export async function addComment(listingId: string, body: string): Promise<Result<CommentPage>> {
  if (!UUID_RE.test(listingId) || typeof body !== "string") return { ok: false, code: "unknown" };
  const text = body.trim();
  if (text.length < 1) return { ok: false, code: "comment_empty" };
  if (text.length > 500) return { ok: false, code: "comment_too_long" };
  if (!(await getSession())) return { ok: false, code: "auth" };
  try {
    await serverApi(`/listings/${listingId}/comments`, { method: "POST", body: JSON.stringify({ body: text }) });
  } catch (e) {
    return fail(e);
  }
  return loadComments(listingId, null);
}

export async function deleteComment(commentId: string): Promise<Result> {
  if (!UUID_RE.test(commentId)) return { ok: false, code: "unknown" };
  try {
    await serverApi(`/comments/${commentId}`, { method: "DELETE" });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function reportListing(listingId: string, reason: string, note: string): Promise<Result> {
  if (!UUID_RE.test(listingId)) return { ok: false, code: "unknown" };
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) return { ok: false, code: "reason_required" };
  const trimmed = typeof note === "string" ? note.trim().slice(0, 500) : "";
  if (!(await getSession())) return { ok: false, code: "auth" };
  try {
    await serverApi("/reports", {
      method: "POST",
      body: JSON.stringify({ targetType: "listing", targetId: listingId, reason, ...(trimmed ? { note: trimmed } : {}) }),
    });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Opens (or reuses) the buyer's conversation about this listing and goes to the thread. */
export async function startConversation(listingId: string): Promise<Result> {
  if (!UUID_RE.test(listingId)) return { ok: false, code: "unknown" };
  if (!(await getSession())) redirect(`/giris?next=${encodeURIComponent(`/elan/${listingId}`)}`);
  let conversationId: string;
  try {
    const conv = await serverApi<{ id: string }>("/conversations", { method: "POST", body: JSON.stringify({ listingId }) });
    conversationId = conv.id;
  } catch (e) {
    return fail(e);
  }
  if (!UUID_RE.test(conversationId)) return { ok: false, code: "unknown" };
  await recordEvent(listingId, "message_start");
  redirect(`/gelenler/${conversationId}`);
}
