import "server-only";
import { cache } from "react";
import { serverApi } from "@/lib/server/api";
import type { ConversationSummary, InboxCounts } from "./types";

/** One fetch per request even when both the list layout and the thread page need the conversations. */
export const getConversations = cache(() => serverApi<ConversationSummary[]>("/conversations"));

export const getInboxCounts = cache(() =>
  serverApi<InboxCounts>("/me/inbox-counts").catch((): InboxCounts => ({ messages: 0, notifications: 0 })),
);
