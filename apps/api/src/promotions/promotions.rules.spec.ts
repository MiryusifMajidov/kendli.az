import {
  canTransitionPayment,
  canTransitionPromotion,
  decidePaymentAction,
  isWebhookSecretUsable,
  needsAutoBump,
  priceList,
  signPayload,
  verifySignature,
  vipWindow,
} from './promotions.rules.js';

const now = new Date('2026-12-13T10:00:00Z');
const day = 24 * 3600_000;

describe('vipWindow', () => {
  it('starts now when the listing has no VIP', () => {
    const w = vipWindow(now, null, 7);
    expect(w.startsAt).toEqual(now);
    expect(w.endsAt).toEqual(new Date(now.getTime() + 7 * day));
  });

  it('starts now when the previous VIP already ended', () => {
    const w = vipWindow(now, new Date(now.getTime() - day), 30);
    expect(w.startsAt).toEqual(now);
    expect(w.endsAt).toEqual(new Date(now.getTime() + 30 * day));
  });

  it('stacks on top of a running VIP', () => {
    const until = new Date(now.getTime() + 3 * day);
    const w = vipWindow(now, until, 7);
    expect(w.startsAt).toEqual(until);
    expect(w.endsAt).toEqual(new Date(now.getTime() + 10 * day));
  });

  it('stacks a vip30 on a running vip30 without losing paid days', () => {
    const w = vipWindow(now, new Date(now.getTime() + 20 * day), 30);
    expect(w.endsAt).toEqual(new Date(now.getTime() + 50 * day));
  });
});

describe('needsAutoBump', () => {
  it('only applies to vip30', () => {
    expect(needsAutoBump('vip7', null, now)).toBe(false);
    expect(needsAutoBump('bump', null, now)).toBe(false);
  });

  it('bumps when never bumped or after 7 days', () => {
    expect(needsAutoBump('vip30', null, now)).toBe(true);
    expect(needsAutoBump('vip30', new Date(now.getTime() - 7 * day), now)).toBe(true);
    expect(needsAutoBump('vip30', new Date(now.getTime() - 6 * day), now)).toBe(false);
  });
});

describe('isWebhookSecretUsable', () => {
  const strong = 'x'.repeat(32);

  it('rejects the committed default and short secrets outside development', () => {
    expect(isWebhookSecretUsable('production', 'dev-webhook-secret-change-me')).toBe(false);
    expect(isWebhookSecretUsable('staging', 'short')).toBe(false);
    expect(isWebhookSecretUsable('production', strong)).toBe(true);
  });

  it('allows the default in development but never an empty secret', () => {
    expect(isWebhookSecretUsable('development', 'dev-webhook-secret-change-me')).toBe(true);
    expect(isWebhookSecretUsable('development', '')).toBe(false);
  });
});

describe('state transitions', () => {
  it('allows only forward payment transitions', () => {
    expect(canTransitionPayment('created', 'succeeded')).toBe(true);
    expect(canTransitionPayment('created', 'failed')).toBe(true);
    expect(canTransitionPayment('succeeded', 'refunded')).toBe(true);
    expect(canTransitionPayment('failed', 'succeeded')).toBe(false);
    expect(canTransitionPayment('succeeded', 'failed')).toBe(false);
    expect(canTransitionPayment('refunded', 'succeeded')).toBe(false);
  });

  it('allows only forward promotion transitions', () => {
    expect(canTransitionPromotion('pending', 'active')).toBe(true);
    expect(canTransitionPromotion('active', 'expired')).toBe(true);
    expect(canTransitionPromotion('expired', 'active')).toBe(false);
    expect(canTransitionPromotion('cancelled', 'active')).toBe(false);
  });

  it('decides webhook actions idempotently', () => {
    expect(decidePaymentAction('created', 'succeeded')).toBe('activate');
    expect(decidePaymentAction('created', 'failed')).toBe('fail');
    expect(decidePaymentAction('succeeded', 'succeeded')).toBe('noop');
    expect(decidePaymentAction('failed', 'failed')).toBe('noop');
    expect(decidePaymentAction('succeeded', 'failed')).toBe('conflict');
    expect(decidePaymentAction('failed', 'succeeded')).toBe('conflict');
  });
});

describe('webhook signature', () => {
  const secret = 'test-secret';
  const body = Buffer.from('{"paymentId":"x","status":"succeeded"}');

  it('accepts a valid signature with or without prefix', () => {
    const sig = signPayload(secret, body);
    expect(verifySignature(secret, body, sig)).toBe(true);
    expect(verifySignature(secret, body, `sha256=${sig}`)).toBe(true);
  });

  it('rejects missing, malformed, wrong-secret and tampered signatures', () => {
    const sig = signPayload(secret, body);
    expect(verifySignature(secret, body, undefined)).toBe(false);
    expect(verifySignature(secret, body, 'abc')).toBe(false);
    expect(verifySignature('other', body, sig)).toBe(false);
    expect(verifySignature(secret, Buffer.from(body.toString() + ' '), sig)).toBe(false);
  });
});

describe('priceList', () => {
  it('lists every type with a positive price', () => {
    const list = priceList();
    expect(list.map((p) => p.type)).toEqual(['bump', 'vip7', 'vip30']);
    expect(list.every((p) => p.amountQ > 0)).toBe(true);
  });
});
