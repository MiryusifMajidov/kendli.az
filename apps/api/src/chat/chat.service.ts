import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, count, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { conversations, listingPhotos, listings, messages, userBlocks, users } from '../database/schema/index.js';
import type { Env } from '../config/env.js';
import { cardPhotoUrl } from '../common/listing-cards.js';
import { Events, type MessageCreatedEvent } from '../common/events.js';
import { BlocksService } from './blocks.service.js';
import { ChatRealtime } from './chat-realtime.service.js';
import { ChatRateLimiter } from './chat-rate-limiter.service.js';
import type { SendMessageInput } from './chat.dto.js';
import {
  PAGE_SIZE, buildPreview, decodeCursor, encodeCursor, isAllowedMediaKey, mediaObjectPath, messagingRestriction,
  otherParticipant, participantRole, readEventPayload, startConversationError, type ConversationParties, type MessageType,
} from './chat.rules.js';

type MessageRow = typeof messages.$inferSelect;
type ConversationRow = typeof conversations.$inferSelect;

const INBOX_LIMIT = 200;

@Injectable()
export class ChatService {
  private readonly publicBase: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly blocks: BlocksService,
    private readonly realtime: ChatRealtime,
    private readonly rateLimiter: ChatRateLimiter,
    private readonly events: EventEmitter2,
    config: ConfigService<Env, true>,
  ) {
    this.publicBase = config.get('S3_PUBLIC_BASE', { infer: true }).replace(/\/+$/, '');
  }

  async startConversation(buyerId: string, listingId: string) {
    const [listing] = await this.db
      .select({ userId: listings.userId, status: listings.status })
      .from(listings)
      .where(eq(listings.id, listingId));
    const error = startConversationError(listing, buyerId);
    if (error === 'listing_not_found') throw new NotFoundException({ code: error });
    if (error) throw new ForbiddenException({ code: error });
    const sellerId = listing!.userId;
    await this.assertCanMessage(buyerId, sellerId);

    let conv = await this.findConversation(listingId, buyerId);
    if (!conv) {
      await this.rateLimiter.consumeNewConversation(buyerId);
      await this.db.insert(conversations).values({ listingId, buyerId, sellerId }).onConflictDoNothing();
      conv = await this.findConversation(listingId, buyerId);
    }
    return this.toConversationDto(conv!, buyerId);
  }

  listConversations(userId: string) {
    return this.inbox(userId);
  }

  /** One thread in the same shape as an inbox item. Non-members get the same 404 as a missing thread. */
  async getConversation(userId: string, conversationId: string) {
    const [item] = await this.inbox(userId, conversationId);
    if (!item) throw new NotFoundException({ code: 'conversation_not_found' });
    return item;
  }

  private async inbox(userId: string, conversationId?: string) {
    const otherId = sql`case when ${conversations.buyerId} = ${userId} then ${conversations.sellerId} else ${conversations.buyerId} end`;
    const rows = await this.db
      .select({
        id: conversations.id,
        isSeller: sql<boolean>`${conversations.sellerId} = ${userId}`,
        lastMessageAt: conversations.lastMessageAt,
        listingId: listings.id,
        listingTitle: listings.title,
        listingPriceTotalQ: listings.priceTotalQ,
        photoKey: sql<string | null>`(select ${listingPhotos.objectKey} from ${listingPhotos}
          where ${listingPhotos.listingId} = ${conversations.listingId}
          order by ${listingPhotos.position}, ${listingPhotos.id} limit 1)`,
        otherUserId: users.id,
        otherName: users.name,
        otherAvatarUrl: users.avatarUrl,
        otherVerifiedLevel: users.verifiedLevel,
        otherDeletedAt: users.deletedAt,
        otherCanCall: sql<boolean>`${users.phone} is not null and ${users.id} = ${conversations.sellerId}`,
        blockedByMe: sql<boolean>`exists (select 1 from ${userBlocks}
          where ${userBlocks.blockerId} = ${userId} and ${userBlocks.blockedId} = ${users.id})`,
        // Same ordering as message paging so type and body always come from the same row.
        lastType: sql<MessageType | null>`(select m.type from messages m
          where m.conversation_id = ${conversations.id} order by m.created_at desc, m.id desc limit 1)`,
        lastBody: sql<string | null>`(select m.body from messages m
          where m.conversation_id = ${conversations.id} order by m.created_at desc, m.id desc limit 1)`,
        unreadCount: sql<number>`(select count(*)::int from messages m
          where m.conversation_id = ${conversations.id} and m.sender_id <> ${userId} and m.read_at is null)`,
      })
      .from(conversations)
      .innerJoin(listings, eq(listings.id, conversations.listingId))
      .innerJoin(users, eq(users.id, otherId))
      .where(
        and(
          or(eq(conversations.buyerId, userId), eq(conversations.sellerId, userId)),
          // Opening a chat creates the thread; the seller's list shows it once something is written in it.
          conversationId
            ? eq(conversations.id, conversationId)
            : or(
                eq(conversations.buyerId, userId),
                sql`exists (select 1 from messages m where m.conversation_id = ${conversations.id})`,
              ),
        ),
      )
      .orderBy(desc(conversations.lastMessageAt))
      .limit(conversationId ? 1 : INBOX_LIMIT);

    return rows.map((r) => ({
      id: r.id,
      /** The viewer is the seller here; clients choose their quick replies by it. */
      isSeller: r.isSeller,
      listing: {
        id: r.listingId,
        title: r.listingTitle,
        priceTotalQ: r.listingPriceTotalQ,
        photoKey: r.photoKey,
        photoUrl: cardPhotoUrl(this.publicBase, r.photoKey),
      },
      // A deleted account keeps its threads but no longer shows its profile.
      otherParty: {
        id: r.otherUserId,
        name: r.otherDeletedAt ? null : r.otherName,
        avatarUrl: r.otherDeletedAt ? null : r.otherAvatarUrl,
        verifiedLevel: r.otherDeletedAt ? 0 : r.otherVerifiedLevel,
        deleted: r.otherDeletedAt !== null,
        /** Only a seller who has a number can be called; buyers are never exposed. */
        canCall: r.otherDeletedAt === null && r.otherCanCall,
      },
      /** Only the viewer's own block, so nobody learns from here that they were blocked. */
      blockedByMe: r.blockedByMe,
      lastMessage: r.lastType ? buildPreview(r.lastType, r.lastBody) : null,
      unreadCount: r.unreadCount,
      updatedAt: r.lastMessageAt,
    }));
  }

  async listMessages(userId: string, conversationId: string, rawCursor?: string) {
    await this.requireParticipant(conversationId, userId);
    const cursor = rawCursor ? decodeCursor(rawCursor) : null;
    if (rawCursor && !cursor) throw new BadRequestException({ code: 'invalid_cursor' });

    const rows = await this.db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          cursor ? sql`(${messages.createdAt}, ${messages.id}) < (${cursor.createdAt.toISOString()}::timestamptz, ${cursor.id}::uuid)` : undefined,
        ),
      )
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(PAGE_SIZE + 1);

    const page = rows.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    return {
      items: page.map((m) => this.toMessageDto(m)),
      nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor(last) : null,
    };
  }

  async sendMessage(senderId: string, conversationId: string, input: SendMessageInput) {
    const conv = await this.requireParticipant(conversationId, senderId);
    if (input.type !== 'text' && !isAllowedMediaKey(input.type, input.mediaKey, senderId)) {
      throw new BadRequestException({ code: 'invalid_media_key' });
    }
    const recipientId = otherParticipant(conv, senderId);
    await this.assertCanMessage(senderId, recipientId);
    await this.rateLimiter.consume(senderId);

    // Millisecond timestamps set here keep the (created_at, id) cursor exact after a JS Date round trip.
    const now = new Date();
    const message = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(messages)
        .values({
          conversationId,
          senderId,
          type: input.type,
          body: input.type === 'text' ? input.body : null,
          mediaKey: input.type === 'text' ? null : input.mediaKey,
          durationS: input.type === 'voice' ? input.durationS : null,
          createdAt: now,
        })
        .returning();
      await tx.update(conversations).set({ lastMessageAt: now }).where(eq(conversations.id, conversationId));
      return row!;
    });

    const dto = this.toMessageDto(message);
    this.realtime.toUsers([senderId, recipientId], 'message', dto);
    this.events.emit(Events.MessageCreated, {
      messageId: message.id,
      conversationId,
      senderId,
      recipientId,
      preview: buildPreview(message.type, message.body),
    } satisfies MessageCreatedEvent);
    return dto;
  }

  async markRead(userId: string, conversationId: string) {
    const conv = await this.requireParticipant(conversationId, userId);
    const readAt = new Date();
    const updated = await this.db
      .update(messages)
      .set({ readAt })
      .where(and(eq(messages.conversationId, conversationId), ne(messages.senderId, userId), isNull(messages.readAt)))
      .returning({ id: messages.id });
    if (updated.length > 0) {
      this.realtime.toUsers([userId, otherParticipant(conv, userId)], 'read', readEventPayload(conversationId, userId, readAt));
    }
    return { conversationId, readAt, updated: updated.length };
  }

  async unreadTotal(userId: string) {
    const [row] = await this.db
      .select({ total: count() })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(
        and(
          or(eq(conversations.buyerId, userId), eq(conversations.sellerId, userId)),
          ne(messages.senderId, userId),
          isNull(messages.readAt),
        ),
      );
    return { count: row?.total ?? 0 };
  }

  /**
   * Returns the other participant when userId belongs to the conversation and neither side has blocked
   * the other, otherwise null. Used to decide whether ephemeral signals (typing) may be forwarded.
   */
  async reachableCounterpartOf(conversationId: string, userId: string): Promise<string | null> {
    const conv = await this.findParties(conversationId);
    if (!participantRole(conv, userId)) return null;
    const otherId = otherParticipant(conv!, userId);
    return (await this.blocks.isBlockedEitherWay(userId, otherId)) ? null : otherId;
  }

  private async assertCanMessage(senderId: string, recipientId: string) {
    const accounts = await this.db
      .select({ id: users.id, blockedAt: users.blockedAt, deletedAt: users.deletedAt })
      .from(users)
      .where(inArray(users.id, [senderId, recipientId]));
    const restriction = messagingRestriction(
      accounts.find((a) => a.id === senderId),
      accounts.find((a) => a.id === recipientId),
    );
    if (restriction) throw new ForbiddenException({ code: restriction });
    if (await this.blocks.isBlockedEitherWay(senderId, recipientId)) throw new ForbiddenException({ code: 'blocked' });
  }

  private async requireParticipant(conversationId: string, userId: string): Promise<ConversationParties> {
    const conv = await this.findParties(conversationId);
    // Non-members get the same 404 as a missing thread so ids cannot be probed.
    if (!participantRole(conv, userId)) throw new NotFoundException({ code: 'conversation_not_found' });
    return conv!;
  }

  private async findParties(conversationId: string): Promise<ConversationParties | undefined> {
    const [conv] = await this.db
      .select({ buyerId: conversations.buyerId, sellerId: conversations.sellerId })
      .from(conversations)
      .where(eq(conversations.id, conversationId));
    return conv;
  }

  private async findConversation(listingId: string, buyerId: string): Promise<ConversationRow | undefined> {
    const [conv] = await this.db
      .select()
      .from(conversations)
      .where(and(eq(conversations.listingId, listingId), eq(conversations.buyerId, buyerId)));
    return conv;
  }

  private toConversationDto(c: ConversationRow, viewerId: string) {
    return {
      id: c.id,
      isSeller: c.sellerId === viewerId,
      listingId: c.listingId,
      buyerId: c.buyerId,
      sellerId: c.sellerId,
      createdAt: c.createdAt,
      lastMessageAt: c.lastMessageAt,
    };
  }

  private toMessageDto(m: MessageRow) {
    return {
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      type: m.type,
      body: m.body,
      mediaKey: m.mediaKey,
      mediaUrl: m.mediaKey ? `${this.publicBase}/${mediaObjectPath(m.mediaKey)}` : null,
      durationS: m.durationS,
      createdAt: m.createdAt,
      readAt: m.readAt,
    };
  }
}
