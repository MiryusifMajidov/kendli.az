import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, eq } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { listings, payments, promotions } from '../database/schema/index.js';
import { Events, type PaymentSucceededEvent } from '../common/events.js';
import {
  canTransitionPromotion,
  decidePaymentAction,
  isVip,   VIP_DAYS,
  vipWindow,
  type ProviderOutcome,
} from './promotions.rules.js';

export interface SettleResult {
  paymentId: string;
  status: 'succeeded' | 'failed';
  changed: boolean;
}

/** Applies a provider outcome to a payment and its promotion. Safe to call repeatedly. */
@Injectable()
export class PromotionActivationService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly events: EventEmitter2,
  ) {}

  async settle(paymentId: string, outcome: ProviderOutcome, providerRef?: string): Promise<SettleResult> {
    const result = await this.db.transaction(async (tx) => {
      const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for('update');
      if (!payment) throw new NotFoundException({ code: 'payment_not_found' });
      if (providerRef && payment.providerRef && payment.providerRef !== providerRef) {
        throw new ConflictException({ code: 'provider_ref_mismatch' });
      }

      const action = decidePaymentAction(payment.status, outcome);
      if (action === 'conflict') throw new ConflictException({ code: 'payment_state_conflict', status: payment.status });
      if (action === 'noop') return { payment, changed: false };

      const now = new Date();
      await tx
        .update(payments)
        .set({ status: outcome, providerRef: providerRef ?? payment.providerRef, updatedAt: now })
        .where(eq(payments.id, payment.id));

      if (action === 'fail') {
        await tx
          .update(promotions)
          .set({ status: 'cancelled' })
          .where(and(eq(promotions.id, payment.promotionId), eq(promotions.status, 'pending')));
        return { payment, changed: true };
      }

      const [promo] = await tx.select().from(promotions).where(eq(promotions.id, payment.promotionId)).for('update');
      if (!promo || !canTransitionPromotion(promo.status, 'active')) throw new ConflictException({ code: 'promotion_state_conflict' });
      const [listing] = await tx
        .select({ vipUntil: listings.vipUntil })
        .from(listings)
        .where(eq(listings.id, promo.listingId))
        .for('update');
      if (!listing) throw new NotFoundException({ code: 'listing_not_found' });

      if (isVip(promo.type)) {
        const window = vipWindow(now, listing.vipUntil, VIP_DAYS[promo.type]);
        await tx.update(listings).set({ vipUntil: window.endsAt, bumpedAt: now }).where(eq(listings.id, promo.listingId));
        await tx
          .update(promotions)
          .set({ status: 'active', startsAt: window.startsAt, endsAt: window.endsAt, lastAutoBumpAt: now })
          .where(eq(promotions.id, promo.id));
      } else {
        // A bump is a one-off action: it is used up the moment it is applied.
        await tx.update(listings).set({ bumpedAt: now }).where(eq(listings.id, promo.listingId));
        await tx
          .update(promotions)
          .set({ status: 'expired', startsAt: now, endsAt: now })
          .where(eq(promotions.id, promo.id));
      }
      return { payment, changed: true };
    });

    const { payment, changed } = result;
    if (changed && outcome === 'succeeded') {
      const event: PaymentSucceededEvent = { paymentId: payment.id, userId: payment.userId, promotionId: payment.promotionId };
      this.events.emit(Events.PaymentSucceeded, event);
    }
    return { paymentId: payment.id, status: outcome, changed };
  }
}
