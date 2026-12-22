import {
  ForbiddenException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, lt } from 'drizzle-orm';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../database/database.module.js';
import { listings, payments, promotions } from '../database/schema/index.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './payment-provider.js';
import { PromotionActivationService } from './promotion-activation.service.js';
import { PaymentWebhook, type PaymentHistoryQueryInput } from './promotions.dto.js';
import { isWebhookSecretUsable, priceList, PROMOTION_PRICES_Q, verifySignature, type PromotionType } from './promotions.rules.js';

@Injectable()
export class PromotionsService {
  private readonly logger = new Logger(PromotionsService.name);

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    private readonly activation: PromotionActivationService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Empty while promotions are switched off. */
  prices() {
    return this.provider.name === 'off' ? [] : priceList();
  }

  async purchase(userId: string, listingId: string, type: PromotionType) {
    // Before anything is written: otherwise every attempt would leave a failed payment behind.
    if (this.provider.name === 'off') throw new NotFoundException({ code: 'promotions_disabled' });
    const [listing] = await this.db
      .select({ userId: listings.userId, status: listings.status, title: listings.title })
      .from(listings)
      .where(eq(listings.id, listingId));
    if (!listing) throw new NotFoundException({ code: 'listing_not_found' });
    if (listing.userId !== userId) throw new ForbiddenException({ code: 'not_listing_owner' });
    if (listing.status !== 'active') throw new UnprocessableEntityException({ code: 'listing_not_active' });

    const amountQ = PROMOTION_PRICES_Q[type];
    const payment = await this.db.transaction(async (tx) => {
      const [promo] = await tx.insert(promotions).values({ listingId, userId, type }).returning({ id: promotions.id });
      const [row] = await tx
        .insert(payments)
        .values({ userId, promotionId: promo!.id, amountQ, provider: this.provider.name })
        .returning({ id: payments.id, promotionId: payments.promotionId });
      return row!;
    });

    try {
      const checkout = await this.provider.createCheckout({
        paymentId: payment.id,
        amountQ,
        description: `${type}: ${listing.title}`,
      });
      if (checkout.providerRef) {
        await this.db.update(payments).set({ providerRef: checkout.providerRef }).where(eq(payments.id, payment.id));
      }
      return { paymentId: payment.id, amountQ, checkoutUrl: checkout.checkoutUrl };
    } catch (err) {
      // Report the checkout error to the client even if marking the payment failed also breaks.
      await this.activation
        .settle(payment.id, 'failed')
        .catch((settleErr: unknown) => this.logger.error(`Could not fail payment ${payment.id}`, settleErr as Error));
      throw err;
    }
  }

  async confirmTestPayment(userId: string, paymentId: string) {
    if (this.provider.name !== 'test') throw new NotFoundException({ code: 'test_provider_disabled' });
    const [payment] = await this.db
      .select({ userId: payments.userId, provider: payments.provider })
      .from(payments)
      .where(eq(payments.id, paymentId));
    if (!payment || payment.provider !== 'test') throw new NotFoundException({ code: 'payment_not_found' });
    if (payment.userId !== userId) throw new ForbiddenException({ code: 'not_payment_owner' });
    return this.activation.settle(paymentId, 'succeeded', `test-${paymentId}`);
  }

  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    if (this.provider.name === 'off') throw new NotFoundException({ code: 'promotions_disabled' });
    // Requires NestFactory.create(..., { rawBody: true }); without it the signature cannot be checked.
    if (!rawBody) throw new InternalServerErrorException({ code: 'raw_body_unavailable' });
    const secret = this.config.get('PAYMENT_WEBHOOK_SECRET', { infer: true });
    if (!isWebhookSecretUsable(this.config.get('APP_ENV', { infer: true }), secret)) {
      throw new ServiceUnavailableException({ code: 'payment_webhook_not_configured' });
    }
    if (!verifySignature(secret, rawBody, signature)) throw new UnauthorizedException({ code: 'invalid_signature' });

    let json: unknown;
    try {
      json = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new UnprocessableEntityException({ code: 'invalid_payload' });
    }
    const parsed = PaymentWebhook.safeParse(json);
    if (!parsed.success) throw new UnprocessableEntityException({ code: 'invalid_payload' });
    const { paymentId, providerRef, status } = parsed.data;
    return this.activation.settle(paymentId, status, providerRef);
  }

  async history(userId: string, q: PaymentHistoryQueryInput) {
    const conditions = [eq(payments.userId, userId)];
    if (q.before) conditions.push(lt(payments.createdAt, new Date(q.before)));
    return this.db
      .select({
        id: payments.id,
        amountQ: payments.amountQ,
        currency: payments.currency,
        status: payments.status,
        createdAt: payments.createdAt,
        promotion: {
          id: promotions.id,
          type: promotions.type,
          status: promotions.status,
          listingId: promotions.listingId,
          startsAt: promotions.startsAt,
          endsAt: promotions.endsAt,
        },
        listingTitle: listings.title,
      })
      .from(payments)
      .innerJoin(promotions, eq(promotions.id, payments.promotionId))
      .leftJoin(listings, eq(listings.id, promotions.listingId))
      .where(and(...conditions))
      .orderBy(desc(payments.createdAt))
      .limit(q.limit);
  }
}
