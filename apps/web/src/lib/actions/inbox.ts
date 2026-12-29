"use server";

import { serverApi, ServerApiError } from "@/lib/server/api";
import { getSession } from "@/lib/server/session";
import type {
  ActionResult, ChatMessage, ConversationSummary, MessagesPage, NotificationsPage,
} from "@/components/chat/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR = /^[A-Za-z0-9_-]{1,200}$/;
const MAX_VOICE_BYTES = 2 * 1024 * 1024;
const REPORT_REASONS = ["fraud", "fake", "offensive", "other"] as const;
type ReportReason = (typeof REPORT_REASONS)[number];

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  if (!(await getSession())) return { ok: false, code: "auth_required" };
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof ServerApiError) {
      // The global throttler and auth guard can answer without a { code } body.
      if (e.code === "unknown" && e.status === 429) return { ok: false, code: "rate_limited" };
      if (e.code === "unknown" && e.status === 401) return { ok: false, code: "auth_required" };
      return { ok: false, code: e.code };
    }
    return { ok: false, code: "network" };
  }
}

const invalid = { ok: false, code: "validation_failed" } as const;

export async function loadConversations(): Promise<ActionResult<ConversationSummary[]>> {
  return run(() => serverApi<ConversationSummary[]>("/conversations"));
}

/** Newest page when cursor is omitted (used for polling), older pages with a cursor. */
export async function loadMessages(conversationId: string, cursor?: string): Promise<ActionResult<MessagesPage>> {
  if (!UUID.test(conversationId) || (cursor !== undefined && !CURSOR.test(cursor))) return invalid;
  const qs = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return run(() => serverApi<MessagesPage>(`/conversations/${conversationId}/messages${qs}`));
}

export async function sendTextMessage(conversationId: string, body: string): Promise<ActionResult<ChatMessage>> {
  const text = typeof body === "string" ? body.trim() : "";
  if (!UUID.test(conversationId) || !text || text.length > 2000) return invalid;
  return run(() =>
    serverApi<ChatMessage>(`/conversations/${conversationId}/messages`, {
      method: "POST",
      body: JSON.stringify({ type: "text", body: text }),
    }),
  );
}

/** Uploads a recorded voice note, then posts it to the conversation as a voice message. */
export async function sendVoiceMessage(formData: FormData): Promise<ActionResult<ChatMessage>> {
  const conversationId = formData.get("conversationId");
  const audio = formData.get("audio");
  const durationS = Math.round(Number(formData.get("durationS")));
  if (typeof conversationId !== "string" || !UUID.test(conversationId)) return invalid;
  if (!(audio instanceof File) || audio.size === 0) return invalid;
  if (audio.size > MAX_VOICE_BYTES) return { ok: false, code: "file_too_large" };
  if (!audio.type.startsWith("audio/")) return { ok: false, code: "unsupported_media_type" };
  if (!Number.isInteger(durationS) || durationS < 1 || durationS > 60) return invalid;

  return run(async () => {
    const upload = new FormData();
    upload.append("audio", audio, audio.name || "voice.webm");
    upload.append("durationS", String(durationS));
    const { key } = await serverApi<{ key: string; url: string }>("/media/voice", { method: "POST", body: upload });
    return serverApi<ChatMessage>(`/conversations/${conversationId}/messages`, {
      method: "POST",
      body: JSON.stringify({ type: "voice", mediaKey: key, durationS }),
    });
  });
}

export async function markConversationRead(conversationId: string): Promise<ActionResult<{ readAt: string; updated: number }>> {
  if (!UUID.test(conversationId)) return invalid;
  return run(() => serverApi<{ readAt: string; updated: number }>(`/conversations/${conversationId}/read`, { method: "POST" }));
}

export async function reportTarget(
  targetType: "user" | "message",
  targetId: string,
  reason: ReportReason,
  note?: string,
): Promise<ActionResult<null>> {
  if ((targetType !== "user" && targetType !== "message") || !UUID.test(targetId)) return invalid;
  if (!REPORT_REASONS.includes(reason)) return invalid;
  const cleanNote = typeof note === "string" ? note.trim().slice(0, 500) : "";
  return run(async () => {
    await serverApi("/reports", {
      method: "POST",
      body: JSON.stringify({ targetType, targetId, reason, ...(cleanNote ? { note: cleanNote } : {}) }),
    });
    return null;
  });
}

export async function blockUser(userId: string): Promise<ActionResult<null>> {
  if (!UUID.test(userId)) return invalid;
  return run(async () => {
    await serverApi(`/users/${userId}/block`, { method: "POST" });
    return null;
  });
}

export async function unblockUser(userId: string): Promise<ActionResult<null>> {
  if (!UUID.test(userId)) return invalid;
  return run(async () => {
    await serverApi(`/users/${userId}/block`, { method: "DELETE" });
    return null;
  });
}

export async function loadNotifications(cursor?: string): Promise<ActionResult<NotificationsPage>> {
  if (cursor !== undefined && !CURSOR.test(cursor)) return invalid;
  const qs = cursor ? `&cursor=${encodeURIComponent(cursor)}` : "";
  return run(() => serverApi<NotificationsPage>(`/me/notifications?limit=20${qs}`));
}

export async function markNotificationRead(id: string): Promise<ActionResult<null>> {
  if (!UUID.test(id)) return invalid;
  return run(async () => {
    await serverApi(`/me/notifications/${id}/read`, { method: "POST" });
    return null;
  });
}

export async function markAllNotificationsRead(): Promise<ActionResult<null>> {
  return run(async () => {
    await serverApi("/me/notifications/read-all", { method: "POST" });
    return null;
  });
}
