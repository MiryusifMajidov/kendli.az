import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isSessionOver, serverApi } from "@/lib/server/api";
import type { ConversationSummary, InboxCounts } from "./types";

/** A failed load shows an error in its place, but a session the API no longer accepts is closed, as on the account pages. */
export function nullOrEndSession(e: unknown): null {
  if (isSessionOver(e)) redirect("/session/end");
  return null;
}

/** One fetch per request even when both the list layout and the thread page need the conversations. */
export const getConversations = cache(() => serverApi<ConversationSummary[]>("/conversations"));

export const getInboxCounts = cache(() =>
  serverApi<InboxCounts>("/me/inbox-counts").catch((): InboxCounts => ({ messages: 0, notifications: 0 })),
);
