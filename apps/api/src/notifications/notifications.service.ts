import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, isNull, notInArray, sql, type SQL } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { notificationPrefs, notifications, pushTokens, users } from '../database/schema/index.js';
import {
  decodeCursor, encodeCursor, type InboxQueryInput, type PrefInput, type PushTokenInput,
} from './notifications.dto.js';
import { PushService } from './push.service.js';
import { NOTIFICATION_TYPES, pushChannel, renderNotification, type Lang, type TemplateParams } from './templates.js';

const MAX_PUSH_TOKENS_PER_USER = 10;

export interface Recipient {
  id: string;
  lang: Lang;
}

/** Missing pref row means the user never opted out. */
export function prefsToMap(rows: { type: string; enabled: boolean }[]): Record<string, boolean> {
  const stored = new Map(rows.map((r) => [r.type, r.enabled]));
  return Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t, stored.get(t) ?? true]));
}

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly push: PushService,
  ) {}

  async findRecipient(userId: string): Promise<Recipient | null> {
    const [row] = await this.db
      .select({ id: users.id, lang: users.lang })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Stores an inbox row in the recipient's language and pushes it, unless the user muted this type. */
  async notify(recipient: Recipient, params: TemplateParams, data: Record<string, string>): Promise<void> {
    const [pref] = await this.db
      .select({ enabled: notificationPrefs.enabled })
      .from(notificationPrefs)
      .where(and(eq(notificationPrefs.userId, recipient.id), eq(notificationPrefs.type, params.type)))
      .limit(1);
    if (pref && !pref.enabled) return;

    const text = renderNotification(recipient.lang, params);
    const [row] = await this.db
      .insert(notifications)
      .values({ userId: recipient.id, type: params.type, title: text.title, body: text.body, data })
      .returning({ id: notifications.id });
    await this.push.deliver(recipient.id, params.type, {
      ...text,
      data: { ...data, type: params.type, notificationId: row.id },
      channelId: pushChannel(params.type),
      // One entry per conversation in the notification shade.
      tag: params.type === 'message' ? data.conversationId : undefined,
    });
  }

  async inbox(userId: string, q: InboxQueryInput) {
    const where: SQL[] = [eq(notifications.userId, userId)];
    if (q.cursor) {
      const c = decodeCursor(q.cursor);
      if (!c) throw new BadRequestException({ code: 'invalid_cursor' });
      where.push(sql`(${notifications.createdAt}, ${notifications.id}) < (${c.c}::timestamptz, ${c.id}::uuid)`);
    }
    const rows = await this.db
      .select({
        id: notifications.id,
        type: notifications.type,
        title: notifications.title,
        body: notifications.body,
        data: notifications.data,
        readAt: notifications.readAt,
        createdAt: notifications.createdAt,
        // JS dates drop Postgres microseconds, so the cursor carries the exact value as text.
        cursorAt: sql<string>`to_char(${notifications.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
      })
      .from(notifications)
      .where(and(...where))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(q.limit + 1);

    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    const nextCursor = rows.length > q.limit && last ? encodeCursor({ c: last.cursorAt, id: last.id }) : null;
    const items = page.map(({ cursorAt: _cursorAt, ...item }) => item);
    return { items, nextCursor, unreadCount: await this.unreadCount(userId) };
  }

  async markRead(userId: string, id: string) {
    const updated = await this.db
      .update(notifications)
      .set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
      .returning({ id: notifications.id });
    if (updated.length === 0) throw new NotFoundException({ code: 'notification_not_found' });
    return { ok: true };
  }

  async markAllRead(userId: string) {
    await this.db
      .update(notifications)
      .set({ readAt: sql`now()` })
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return { ok: true };
  }

  /** A token belongs to one device; if another account signs in there, the token moves to that account. */
  async savePushToken(userId: string, input: PushTokenInput) {
    await this.db
      .insert(pushTokens)
      .values({ token: input.token, userId, platform: input.platform })
      .onConflictDoUpdate({
        target: pushTokens.token,
        set: { userId, platform: input.platform, updatedAt: sql`now()` },
      });
    // Bounds push fan-out: a client registering tokens in a loop keeps only its newest devices.
    const newest = this.db
      .select({ token: pushTokens.token })
      .from(pushTokens)
      .where(eq(pushTokens.userId, userId))
      .orderBy(desc(pushTokens.updatedAt))
      .limit(MAX_PUSH_TOKENS_PER_USER);
    await this.db
      .delete(pushTokens)
      .where(and(eq(pushTokens.userId, userId), notInArray(pushTokens.token, newest)));
    return { ok: true };
  }

  async deletePushToken(userId: string, token: string) {
    await this.db.delete(pushTokens).where(and(eq(pushTokens.token, token), eq(pushTokens.userId, userId)));
    return { ok: true };
  }

  async prefs(userId: string) {
    const rows = await this.db
      .select({ type: notificationPrefs.type, enabled: notificationPrefs.enabled })
      .from(notificationPrefs)
      .where(eq(notificationPrefs.userId, userId));
    return prefsToMap(rows);
  }

  async setPref(userId: string, input: PrefInput) {
    await this.db
      .insert(notificationPrefs)
      .values({ userId, type: input.type, enabled: input.enabled })
      .onConflictDoUpdate({
        target: [notificationPrefs.userId, notificationPrefs.type],
        set: { enabled: input.enabled },
      });
    return this.prefs(userId);
  }

  async inboxCounts(userId: string) {
    // messages/conversations belong to the chat module; raw SQL keeps this module independent of its schema file.
    const result = await this.db.execute<{ n: number }>(sql`
      select count(*)::int as n
      from messages m
      join conversations c on c.id = m.conversation_id
      where (c.buyer_id = ${userId} or c.seller_id = ${userId})
        and m.sender_id <> ${userId}
        and m.read_at is null`);
    return { messages: result.rows[0]?.n ?? 0, notifications: await this.unreadCount(userId) };
  }

  private async unreadCount(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return row?.n ?? 0;
  }
}
