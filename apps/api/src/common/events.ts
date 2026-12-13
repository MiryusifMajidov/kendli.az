/**
 * Domain events shared between modules. Modules publish with EventEmitter2 and never import each
 * other's services for side effects (notifications, stats, push). Payloads carry ids, not entities.
 */
export const Events = {
  ListingCreated: 'listing.created',
  /** Title or description of a live listing changed (post-moderation): the automatic checks run again. */
  ListingTextEdited: 'listing.text_edited',
  ListingApproved: 'listing.approved',
  ListingRejected: 'listing.rejected',
  ListingMovedToType: 'listing.moved_to_type',
  ListingPriceDropped: 'listing.price_dropped',
  CommentCreated: 'comment.created',
  MessageCreated: 'message.created',
  PromotionExpiring: 'promotion.expiring',
  PaymentSucceeded: 'payment.succeeded',
  VerificationDecided: 'verification.decided',
  SavedSearchMatched: 'saved_search.matched',
} as const;

export interface ListingCreatedEvent { listingId: string; userId: string }
export interface ListingDecisionEvent { listingId: string; userId: string; reason?: string }
export interface ListingMovedEvent { listingId: string; userId: string; typeNameAz: string }
export interface ListingPriceDroppedEvent { listingId: string; oldTotalQ: number; newTotalQ: number }
export interface CommentCreatedEvent { commentId: string; listingId: string; listingOwnerId: string; authorId: string }
export interface MessageCreatedEvent { messageId: string; conversationId: string; senderId: string; recipientId: string; preview: string }
export interface PromotionExpiringEvent { promotionId: string; listingId: string; userId: string; endsAt: string }
export interface PaymentSucceededEvent { paymentId: string; userId: string; promotionId: string }
export interface VerificationDecidedEvent { userId: string; approved: boolean; reason?: string }
export interface SavedSearchMatchedEvent { savedSearchId: string; userId: string; listingIds: string[]; label: string }
