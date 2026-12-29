import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { eq, sql } from 'drizzle-orm';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { listingTypes, listings, users } from '../database/schema/index.js';
import {
  Events,
  type CommentCreatedEvent,
  type ListingCreatedEvent,
  type ListingDecisionEvent,
  type ListingMovedEvent,
  type ListingPriceDroppedEvent,
  type MessageCreatedEvent,
  type PaymentSucceededEvent,
  type PromotionExpiringEvent,
  type SavedSearchMatchedEvent,
  type VerificationDecidedEvent,
} from '../common/events.js';
import { REDIS } from '../redis/redis.module.js';
import { NotificationsService } from './notifications.service.js';
import type { Lang, TemplateParams } from './templates.js';

const MAX_LINKED_LISTINGS = 20;
const PRICE_DROP_INTERVAL_S = 24 * 3600;

/** Turns domain events into inbox notifications. Handlers never throw: a failed notification must not fail the emitter. */
@Injectable()
export class NotificationsListener {
  private readonly logger = new Logger(NotificationsListener.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly notifications: NotificationsService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @OnEvent(Events.ListingCreated)
  onListingCreated(_e: ListingCreatedEvent) {
    // Intentionally silent: the owner just created it and will hear about the moderation decision.
  }

  @OnEvent(Events.ListingApproved, { async: true })
  async onListingApproved(e: ListingDecisionEvent) {
    await this.guard(Events.ListingApproved, async () => {
      const title = await this.listingTitle(e.listingId);
      if (title === null) return;
      await this.toUser(e.userId, { type: 'listing_approved', listingTitle: title }, { listingId: e.listingId });
    });
  }

  @OnEvent(Events.ListingRejected, { async: true })
  async onListingRejected(e: ListingDecisionEvent) {
    await this.guard(Events.ListingRejected, async () => {
      const title = await this.listingTitle(e.listingId);
      if (title === null) return;
      await this.toUser(
        e.userId,
        { type: 'listing_rejected', listingTitle: title, reason: e.reason },
        { listingId: e.listingId },
      );
    });
  }

  @OnEvent(Events.ListingMovedToType, { async: true })
  async onListingMoved(e: ListingMovedEvent) {
    await this.guard(Events.ListingMovedToType, async () => {
      const title = await this.listingTitle(e.listingId);
      if (title === null) return;
      const recipient = await this.notifications.findRecipient(e.userId);
      if (!recipient) return;
      const typeName = recipient.lang === 'ru' ? await this.typeNameRu(e.listingId, e.typeNameAz) : e.typeNameAz;
      await this.notifications.notify(
        recipient,
        { type: 'listing_moved', listingTitle: title, typeName },
        { listingId: e.listingId },
      );
    });
  }

  @OnEvent(Events.CommentCreated, { async: true })
  async onCommentCreated(e: CommentCreatedEvent) {
    if (e.authorId === e.listingOwnerId) return;
    await this.guard(Events.CommentCreated, async () => {
      const title = await this.listingTitle(e.listingId);
      if (title === null) return;
      await this.toUser(
        e.listingOwnerId,
        { type: 'comment', listingTitle: title },
        { listingId: e.listingId, commentId: e.commentId },
      );
    });
  }

  @OnEvent(Events.MessageCreated, { async: true })
  async onMessageCreated(e: MessageCreatedEvent) {
    if (e.senderId === e.recipientId) return;
    await this.guard(Events.MessageCreated, async () => {
      const [sender] = await this.db.select({ name: users.name }).from(users).where(eq(users.id, e.senderId)).limit(1);
      await this.toUser(
        e.recipientId,
        { type: 'message', senderName: sender?.name ?? undefined, preview: e.preview },
        { conversationId: e.conversationId, messageId: e.messageId },
      );
    });
  }

  @OnEvent(Events.ListingPriceDropped, { async: true })
  async onPriceDropped(e: ListingPriceDroppedEvent) {
    if (!(e.newTotalQ < e.oldTotalQ)) return;
    await this.guard(Events.ListingPriceDropped, async () => {
      // At most one alert per listing a day, so raising and lowering the price cannot flood its savers.
      if (!(await this.redis.set(`price-drop:${e.listingId}`, '1', 'EX', PRICE_DROP_INTERVAL_S, 'NX'))) return;
      // saves belongs to the engagement module. Only live listings alert, and never their own owner.
      const savers = await this.db.execute<{ id: string; lang: Lang; title: string }>(sql`
        select u.id, u.lang, l.title
        from saves s
        join users u on u.id = s.user_id
        join listings l on l.id = s.listing_id
        where s.listing_id = ${e.listingId}
          and l.status = 'active'
          and u.deleted_at is null
          and s.user_id <> l.user_id`);
      for (const { id, lang, title } of savers.rows) {
        // One saver's failure must not cost the remaining savers their alert.
        await this.guard(Events.ListingPriceDropped, () =>
          this.notifications.notify(
            { id, lang },
            { type: 'price_dropped', listingTitle: title, newTotalQ: e.newTotalQ },
            { listingId: e.listingId },
          ),
        );
      }
    });
  }

  @OnEvent(Events.PromotionExpiring, { async: true })
  async onPromotionExpiring(e: PromotionExpiringEvent) {
    await this.guard(Events.PromotionExpiring, async () => {
      const title = await this.listingTitle(e.listingId);
      if (title === null) return;
      await this.toUser(
        e.userId,
        { type: 'promotion_expiring', listingTitle: title },
        { listingId: e.listingId, promotionId: e.promotionId, endsAt: e.endsAt },
      );
    });
  }

  @OnEvent(Events.PaymentSucceeded, { async: true })
  async onPaymentSucceeded(e: PaymentSucceededEvent) {
    await this.guard(Events.PaymentSucceeded, () =>
      this.toUser(e.userId, { type: 'payment_succeeded' }, { paymentId: e.paymentId, promotionId: e.promotionId }),
    );
  }

  @OnEvent(Events.VerificationDecided, { async: true })
  async onVerificationDecided(e: VerificationDecidedEvent) {
    await this.guard(Events.VerificationDecided, () =>
      this.toUser(e.userId, { type: 'verification', approved: e.approved, reason: e.reason }, {}),
    );
  }

  @OnEvent(Events.SavedSearchMatched, { async: true })
  async onSavedSearchMatched(e: SavedSearchMatchedEvent) {
    if (e.listingIds.length === 0) return;
    await this.guard(Events.SavedSearchMatched, () =>
      this.toUser(
        e.userId,
        { type: 'saved_search', label: e.label, count: e.listingIds.length },
        // FCM data payloads are capped at 4 KB; the client opens the saved search for the full list.
        { savedSearchId: e.savedSearchId, listingIds: e.listingIds.slice(0, MAX_LINKED_LISTINGS).join(',') },
      ),
    );
  }

  private async toUser(userId: string, params: TemplateParams, data: Record<string, string>) {
    const recipient = await this.notifications.findRecipient(userId);
    if (recipient) await this.notifications.notify(recipient, params, data);
  }

  private async listingTitle(listingId: string): Promise<string | null> {
    const [row] = await this.db.select({ title: listings.title }).from(listings).where(eq(listings.id, listingId)).limit(1);
    return row?.title ?? null;
  }

  /** The event carries only the AZ type name; Russian readers get the type's own RU name when we can find it. */
  private async typeNameRu(listingId: string, fallback: string): Promise<string> {
    const [row] = await this.db
      .select({ nameRu: listingTypes.nameRu })
      .from(listings)
      .innerJoin(listingTypes, eq(listingTypes.id, listings.typeId))
      .where(eq(listings.id, listingId))
      .limit(1);
    return row?.nameRu ?? fallback;
  }

  private async guard(event: string, run: () => Promise<void>) {
    try {
      await run();
    } catch (err) {
      this.logger.error(`failed to notify for ${event}: ${String(err)}`);
    }
  }
}
