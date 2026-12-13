import { createHmac, timingSafeEqual } from 'node:crypto';

export type PromotionType = 'bump' | 'vip7' | 'vip30';
export type PromotionStatus = 'pending' | 'active' | 'expired' | 'cancelled';
export type PaymentStatus = 'created' | 'succeeded' | 'failed' | 'refunded';

export const PROMOTION_TYPES = ['bump', 'vip7', 'vip30'] as const satisfies readonly PromotionType[];

/**
 * Prices in qəpik. PLACEHOLDER VALUES — not final; the commercial price list is still being agreed.
 */
export const PROMOTION_PRICES_Q: Record<PromotionType, number> = {
  bump: 100,
  vip7: 500,
  vip30: 1500,
};

/** VIP length in days; a bump has no duration. */
export const VIP_DAYS: Record<PromotionType, number> = { bump: 0, vip7: 7, vip30: 30 };

export const AUTO_BUMP_INTERVAL_MS = 7 * 24 * 3600_000;
export const EXPIRING_NOTICE_MS = 48 * 3600_000;
const DAY_MS = 24 * 3600_000;

export function isVip(type: PromotionType): boolean {
  return VIP_DAYS[type] > 0;
}

export function priceList() {
  return PROMOTION_TYPES.map((type) => ({ type, amountQ: PROMOTION_PRICES_Q[type], days: VIP_DAYS[type] }));
}

/**
 * VIP time stacks: a purchase made while VIP is still running starts where the current VIP ends,
 * so the seller never loses paid days.
 */
export function vipWindow(now: Date, currentVipUntil: Date | null, days: number): { startsAt: Date; endsAt: Date } {
  const startsAt = currentVipUntil && currentVipUntil.getTime() > now.getTime() ? currentVipUntil : now;
  return { startsAt, endsAt: new Date(startsAt.getTime() + days * DAY_MS) };
}

/** Only vip30 auto-bumps; the activation bump counts as the first one. */
export function needsAutoBump(type: PromotionType, lastAutoBumpAt: Date | null, now: Date): boolean {
  if (type !== 'vip30') return false;
  return !lastAutoBumpAt || now.getTime() - lastAutoBumpAt.getTime() >= AUTO_BUMP_INTERVAL_MS;
}

const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  created: ['succeeded', 'failed'],
  succeeded: ['refunded'],
  failed: [],
  refunded: [],
};

const PROMOTION_TRANSITIONS: Record<PromotionStatus, readonly PromotionStatus[]> = {
  pending: ['active', 'cancelled'],
  active: ['expired', 'cancelled'],
  expired: [],
  cancelled: [],
};

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

export function canTransitionPromotion(from: PromotionStatus, to: PromotionStatus): boolean {
  return PROMOTION_TRANSITIONS[from].includes(to);
}

export type ProviderOutcome = 'succeeded' | 'failed';
export type PaymentAction = 'activate' | 'fail' | 'noop' | 'conflict';

/** Providers retry webhooks, so repeating the outcome a payment already has is a harmless no-op. */
export function decidePaymentAction(current: PaymentStatus, outcome: ProviderOutcome): PaymentAction {
  if (current === outcome) return 'noop';
  if (!canTransitionPayment(current, outcome)) return 'conflict';
  return outcome === 'succeeded' ? 'activate' : 'fail';
}

/** The env default for PAYMENT_WEBHOOK_SECRET is committed to the repo, so only development may use it. */
const DEV_DEFAULT_WEBHOOK_SECRET = 'dev-webhook-secret-change-me';
export const MIN_WEBHOOK_SECRET_LENGTH = 32;

export function isWebhookSecretUsable(appEnv: 'development' | 'staging' | 'production', secret: string): boolean {
  if (appEnv === 'development') return secret.length > 0;
  return secret !== DEV_DEFAULT_WEBHOOK_SECRET && secret.length >= MIN_WEBHOOK_SECRET_LENGTH;
}

export function signPayload(secret: string, rawBody: Buffer): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

/** Accepts a hex HMAC-SHA256 with or without a "sha256=" prefix; compares in constant time. */
export function verifySignature(secret: string, rawBody: Buffer, header: string | undefined): boolean {
  if (!header) return false;
  const given = header.trim().replace(/^sha256=/i, '');
  if (!/^[0-9a-f]{64}$/i.test(given)) return false;
  const expected = Buffer.from(signPayload(secret, rawBody), 'hex');
  return timingSafeEqual(expected, Buffer.from(given, 'hex'));
}
