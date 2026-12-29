/** Shapes returned by the chat and notifications API (apps/api/src/chat, apps/api/src/notifications). */

export type MessageType = "text" | "voice" | "image";

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  body: string | null;
  mediaKey: string | null;
  mediaUrl: string | null;
  durationS: number | null;
  createdAt: string;
  readAt: string | null;
}

export interface MessagesPage {
  items: ChatMessage[];
  nextCursor: string | null;
}

export interface ConversationSummary {
  id: string;
  listing: { id: string; title: string; priceTotalQ: number | null; photoKey: string | null; photoUrl: string | null };
  otherParty: { id: string; name: string | null; avatarUrl: string | null; verifiedLevel: number; deleted: boolean; canCall: boolean };
  lastMessage: string | null;
  unreadCount: number;
  updatedAt: string;
  /** The viewer blocked the other person; a block from the other side is not told. */
  blockedByMe: boolean;
  /** The viewer sells the listing. Missing from older API versions: the role is then unknown. */
  isSeller?: boolean;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, string> | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsPage {
  items: NotificationItem[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface InboxCounts {
  messages: number;
  notifications: number;
}

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; code: string };

/** A message shown before the server confirmed it. */
export interface PendingMessage {
  tempId: string;
  body: string;
  failed: boolean;
}
