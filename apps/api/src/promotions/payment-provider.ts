import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export interface CheckoutRequest {
  paymentId: string;
  amountQ: number;
  description: string;
}

export interface Checkout {
  checkoutUrl: string;
  /** The provider's own order id, when it issues one at checkout time. */
  providerRef?: string;
}

export interface PaymentProvider {
  readonly name: 'off' | 'test' | 'bank';
  createCheckout(req: CheckoutRequest): Promise<Checkout>;
}

/** The free version: nothing is sold. */
export class DisabledPaymentProvider implements PaymentProvider {
  readonly name = 'off' as const;

  async createCheckout(): Promise<Checkout> {
    throw new NotFoundException({ code: 'promotions_disabled' });
  }
}

/** Confirms payments through our own endpoint without moving money. Refused in production. */
export class TestPaymentProvider implements PaymentProvider {
  readonly name = 'test' as const;

  constructor(appEnv: Env['APP_ENV']) {
    if (appEnv === 'production') throw new Error('TestPaymentProvider is not allowed in production');
  }

  async createCheckout(req: CheckoutRequest): Promise<Checkout> {
    return { checkoutUrl: `/api/payments/test/${req.paymentId}/confirm` };
  }
}

/** Placeholder until the bank acquiring contract and API credentials exist. */
export class BankPaymentProvider implements PaymentProvider {
  readonly name = 'bank' as const;

  async createCheckout(): Promise<Checkout> {
    throw new ServiceUnavailableException({ code: 'payment_provider_not_configured' });
  }
}

export const paymentProviderFactory = {
  provide: PAYMENT_PROVIDER,
  inject: [ConfigService],
  useFactory: (config: ConfigService<Env, true>): PaymentProvider => {
    const provider = config.get('PAYMENT_PROVIDER', { infer: true });
    if (provider === 'off') return new DisabledPaymentProvider();
    return provider === 'bank' ? new BankPaymentProvider() : new TestPaymentProvider(config.get('APP_ENV', { infer: true }));
  },
};
