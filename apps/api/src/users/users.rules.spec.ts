import { describe, expect, it } from 'vitest';
import { EditListing, SubmitVerification } from './users.dto.js';
import {
  MAX_PRICE_Q, decodeCursor, encodeCursor, isOwnVerificationKey, markSoldDecision, maskPhone, planListingEdit,
  verificationEligibility, verificationRefusal,
  type EditableListing,
} from './users.rules.js';

const NOW = new Date('2026-12-13T08:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 3600 * 1000);
const USER = '0b6c1f2e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';

describe('maskPhone', () => {
  it('keeps only the last two digits of an AZ number', () => {
    expect(maskPhone('+994501234567')).toBe('+994 ** *** ** 67');
  });
  it('masks unexpected formats without leaking more than two digits', () => {
    expect(maskPhone('12345')).toBe('***45');
    expect(maskPhone('12')).toBe('**');
  });
});

describe('verification eligibility', () => {
  it('requires 30 full days of account age', () => {
    expect(verificationEligibility(daysAgo(29.9), false, NOW).accountAgeOk).toBe(false);
    expect(verificationEligibility(daysAgo(30), false, NOW).accountAgeOk).toBe(true);
  });
  it('reports upheld reports as not clean', () => {
    expect(verificationEligibility(daysAgo(60), true, NOW)).toEqual({
      phoneVerified: true, accountAgeOk: true, noUpheldReports: false,
    });
  });

  const ok = verificationEligibility(daysAgo(60), false, NOW);
  it('allows an eligible user without a pending request', () => {
    expect(verificationRefusal({ verifiedLevel: 1, hasPendingRequest: false, eligibility: ok })).toBeNull();
  });
  it('refuses in priority order', () => {
    expect(verificationRefusal({ verifiedLevel: 2, hasPendingRequest: true, eligibility: ok })).toBe('already_verified');
    expect(verificationRefusal({ verifiedLevel: 0, hasPendingRequest: true, eligibility: ok })).toBe('verification_pending');
    expect(
      verificationRefusal({ verifiedLevel: 0, hasPendingRequest: false, eligibility: verificationEligibility(daysAgo(3), true, NOW) }),
    ).toBe('account_too_new');
    expect(
      verificationRefusal({ verifiedLevel: 0, hasPendingRequest: false, eligibility: verificationEligibility(daysAgo(90), true, NOW) }),
    ).toBe('has_upheld_reports');
  });
});

describe('isOwnVerificationKey', () => {
  it('accepts keys in the caller folder', () => {
    expect(isOwnVerificationKey(`private/verification/${USER}/front.jpg`, USER)).toBe(true);
  });
  it('rejects other users, traversal and the bare prefix', () => {
    expect(isOwnVerificationKey('private/verification/someone-else/front.jpg', USER)).toBe(false);
    expect(isOwnVerificationKey(`private/verification/${USER}/../other/x.jpg`, USER)).toBe(false);
    expect(isOwnVerificationKey(`private/verification/${USER}/`, USER)).toBe(false);
    expect(isOwnVerificationKey(`private/verification/${USER}//x.jpg`, USER)).toBe(false);
    expect(isOwnVerificationKey(`public/verification/${USER}/x.jpg`, USER)).toBe(false);
  });
});

describe('planListingEdit (pre-moderation)', () => {
  const planPre = (c: EditableListing, i: Parameters<typeof planListingEdit>[1]) => planListingEdit(c, i, 'pre');
  const active: EditableListing = { status: 'active', title: 'Traktor satılır', description: 'Yaxşı vəziyyətdə', priceTotalQ: 1_000_000 };

  it('sends an active listing back to moderation when the title changes', () => {
    const plan = planPre(active, { title: 'MTZ traktor satılır' });
    expect(plan).toMatchObject({ ok: true, patch: { title: 'MTZ traktor satılır', status: 'pending' } });
  });
  it('sends a rejected listing back to moderation when the description changes', () => {
    const plan = planPre({ ...active, status: 'rejected' }, { description: 'Yeni təsvir' });
    expect(plan).toMatchObject({ ok: true, patch: { status: 'pending' } });
  });
  it('does not re-moderate when the text is resent unchanged', () => {
    const plan = planPre(active, { title: active.title, description: active.description });
    expect(plan).toEqual({ ok: true, patch: {}, priceDrop: null });
  });
  it('does not re-moderate price, deal or location edits', () => {
    const plan = planPre(active, { dealType: 'rent', village: 'Qaraməmmədli', districtId: 4 });
    expect(plan.ok && plan.patch.status).toBeUndefined();
  });
  it('freezes the text of a sold listing but still allows other edits', () => {
    const sold = { ...active, status: 'sold' as const };
    expect(planPre(sold, { title: 'Yeni ad' })).toEqual({ ok: false, code: 'listing_sold' });
    expect(planPre(sold, { title: sold.title, village: 'Xındırıstan' })).toMatchObject({ ok: true, patch: { village: 'Xındırıstan' } });
  });
  it('keeps a pending listing pending after a text edit', () => {
    const plan = planPre({ ...active, status: 'pending' }, { title: 'Yeni ad' });
    expect(plan).toEqual({ ok: true, patch: { title: 'Yeni ad', lang: 'az' }, priceDrop: null });
  });
  it('sends a rejected listing back to moderation after any real change, but not after none', () => {
    const rejected: EditableListing = { ...active, status: 'rejected' };
    expect(planPre(rejected, { price: { mode: 'total', amountQ: 900_000, quantity: 1 } })).toMatchObject({ patch: { status: 'pending' } });
    expect(planPre(rejected, { districtId: 4 })).toMatchObject({ patch: { status: 'pending' } });
    expect(planPre(rejected, { boundaryChanged: true })).toMatchObject({ patch: { status: 'pending' } });
    expect(planPre(rejected, { title: rejected.title, boundaryChanged: false })).toMatchObject({ patch: {} });
    expect(planPre(rejected, { title: rejected.title })).toEqual({ ok: true, patch: {}, priceDrop: null });
  });
  it('re-detects the language when the text is rewritten', () => {
    expect(planPre(active, { title: 'Продаётся трактор', description: 'В хорошем состоянии' })).toMatchObject({ patch: { lang: 'ru' } });
  });
  it('does not call a smaller quantity a price drop', () => {
    const potatoes: EditableListing = { ...active, priceTotalQ: 50_000, priceUnitQ: 50, quantity: '1000.000' };
    const edit = (amountQ: number, quantity: number) => planPre(potatoes, { price: { mode: 'unit', amountQ, quantity } });
    expect(edit(50, 500)).toMatchObject({ priceDrop: null });
    expect(edit(60, 500)).toMatchObject({ priceDrop: null });
    expect(edit(40, 500)).toMatchObject({ priceDrop: { oldTotalQ: 50_000, newTotalQ: 20_000 } });
    expect(edit(40, 1000)).toMatchObject({ priceDrop: { oldTotalQ: 50_000, newTotalQ: 40_000 } });
  });
  it('accepts only a deal type the stored unit fits', () => {
    const refused = { ok: false, code: 'deal_type_unit_mismatch' };
    const machine = (dealType: 'sale' | 'rent', unit: string): EditableListing => ({ ...active, category: 'machinery', dealType, unit });
    expect(planPre(machine('sale', 'eded'), { dealType: 'rent' })).toEqual(refused);
    expect(planPre(machine('rent', 'gun'), { dealType: 'sale' })).toEqual(refused);
    // Resending the current value is no change, and a listing broken earlier can still be repaired.
    expect(planPre(machine('sale', 'eded'), { dealType: 'sale' })).toMatchObject({ ok: true });
    expect(planPre(machine('rent', 'eded'), { dealType: 'sale' })).toMatchObject({ ok: true });
    const service: EditableListing = { ...active, category: 'service', dealType: 'sale', unit: 'ha' };
    expect(planPre(service, { dealType: 'rent' })).toEqual(refused);
    expect(planPre({ ...active, category: 'land', dealType: 'sale', unit: 'ha' }, { dealType: 'rent' })).toMatchObject({ ok: true });
  });
  it('reports a price drop only for active listings', () => {
    const cheaper = { price: { mode: 'total' as const, amountQ: 500_000, quantity: 1 } };
    for (const status of ['pending', 'rejected', 'sold'] as const) {
      expect(planPre({ ...active, status }, cheaper)).toMatchObject({ ok: true, priceDrop: null });
    }
  });
  it('rejects prices above the stored maximum', () => {
    expect(planPre(active, { price: { mode: 'unit', amountQ: MAX_PRICE_Q, quantity: 2 } })).toEqual({
      ok: false, code: 'invalid_price',
    });
    expect(planPre(active, { price: { mode: 'total', amountQ: MAX_PRICE_Q, quantity: 2 } })).toMatchObject({ ok: true });
  });
  it('re-derives both prices and reports a drop', () => {
    const plan = planPre(active, { price: { mode: 'unit', amountQ: 4_000, quantity: 200 } });
    expect(plan).toEqual({
      ok: true,
      patch: { priceTotalQ: 800_000, priceUnitQ: 4_000, priceMode: 'unit', quantity: '200' },
      priceDrop: { oldTotalQ: 1_000_000, newTotalQ: 800_000 },
    });
  });
  it('does not report a drop for a raise or a listing without a previous price', () => {
    expect(planPre(active, { price: { mode: 'total', amountQ: 2_000_000, quantity: 1 } })).toMatchObject({ priceDrop: null });
    expect(planPre({ ...active, priceTotalQ: null }, { price: { mode: 'total', amountQ: 5, quantity: 1 } }))
      .toMatchObject({ priceDrop: null });
  });
  it('rejects invalid prices and archived listings', () => {
    expect(planPre(active, { price: { mode: 'total', amountQ: 100, quantity: 0 } })).toEqual({ ok: false, code: 'invalid_price' });
    expect(planPre({ ...active, status: 'archived' }, { title: 'x' })).toEqual({ ok: false, code: 'listing_archived' });
  });
  it('makes a service price negotiable: both amounts null, no drop alert, no re-moderation', () => {
    const service: EditableListing = { ...active, category: 'service' };
    expect(planPre(service, { price: { mode: 'negotiable' } })).toEqual({
      ok: true,
      patch: { priceTotalQ: null, priceUnitQ: null, priceMode: 'negotiable' },
      priceDrop: null,
    });
    expect(planPre(service, { price: { mode: 'negotiable', quantity: 3 } })).toMatchObject({ patch: { quantity: '3' } });
  });
  it('refuses a negotiable price outside services', () => {
    expect(planPre({ ...active, category: 'land' }, { price: { mode: 'negotiable' } })).toEqual({ ok: false, code: 'invalid_price' });
    expect(planPre(active, { price: { mode: 'negotiable' } })).toEqual({ ok: false, code: 'invalid_price' });
  });
});

describe('planListingEdit (post-moderation)', () => {
  const active: EditableListing = { status: 'active', title: 'Traktor satılır', description: 'Yaxşı vəziyyətdə', priceTotalQ: 1_000_000 };
  const planPost = (c: EditableListing, i: Parameters<typeof planListingEdit>[1]) => planListingEdit(c, i, 'post');

  it('keeps an active listing live when the title or description changes', () => {
    expect(planPost(active, { title: 'MTZ traktor satılır', description: 'Təzə' })).toEqual({
      ok: true, patch: { title: 'MTZ traktor satılır', description: 'Təzə', lang: 'az' }, priceDrop: null,
    });
  });
  it('still sends a rejected listing back to pending so a removal is not undone by re-wording', () => {
    expect(planPost({ ...active, status: 'rejected' }, { description: 'Yeni təsvir' })).toMatchObject({ ok: true, patch: { status: 'pending' } });
  });
  it('keeps the other rules: sold text frozen, price drop reported', () => {
    expect(planPost({ ...active, status: 'sold' }, { title: 'Yeni ad' })).toEqual({ ok: false, code: 'listing_sold' });
    expect(planPost(active, { price: { mode: 'total', amountQ: 500_000, quantity: 1 } })).toMatchObject({
      ok: true, priceDrop: { oldTotalQ: 1_000_000, newTotalQ: 500_000 },
    });
  });
});

describe('cursor', () => {
  it('round-trips', () => {
    const c = { createdAt: new Date('2026-12-01T10:00:00.123Z'), id: USER };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
  });
  it('rejects garbage instead of throwing', () => {
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor(Buffer.from(JSON.stringify({ t: 'x', id: USER })).toString('base64url'))).toBeNull();
    expect(decodeCursor(Buffer.from(JSON.stringify({ t: NOW.toISOString(), id: "1' or 1=1" })).toString('base64url'))).toBeNull();
  });
});

describe('markSoldDecision', () => {
  it('only lets an approved listing become sold', () => {
    expect(markSoldDecision('active')).toBe('update');
    expect(markSoldDecision('sold')).toBe('noop');
    expect(markSoldDecision('archived')).toBe('listing_archived');
    expect(markSoldDecision('pending')).toBe('listing_not_active');
    expect(markSoldDecision('rejected')).toBe('listing_not_active');
  });
});

describe('EditListing input', () => {
  it('requires the three price fields together', () => {
    expect(EditListing.safeParse({ amountQ: 100 }).success).toBe(false);
    expect(EditListing.safeParse({ priceMode: 'unit', amountQ: 100, quantity: 2.5 }).success).toBe(true);
  });
  it('rejects unbounded or over-precise numbers and empty bodies', () => {
    expect(EditListing.safeParse({ priceMode: 'total', amountQ: MAX_PRICE_Q + 1, quantity: 1 }).success).toBe(false);
    expect(EditListing.safeParse({ priceMode: 'total', amountQ: 100, quantity: 1.2345 }).success).toBe(false);
    expect(EditListing.safeParse({}).success).toBe(false);
    expect(EditListing.safeParse({ userId: USER, title: 'Traktor' }).success).toBe(false);
  });
  it('accepts a negotiable price without amountQ, but not with one', () => {
    expect(EditListing.parse({ priceMode: 'negotiable' })).toEqual({ priceMode: 'negotiable' });
    expect(EditListing.safeParse({ priceMode: 'negotiable', quantity: 2 }).success).toBe(true);
    expect(EditListing.safeParse({ priceMode: 'negotiable', amountQ: 100, quantity: 2 }).success).toBe(false);
  });
  it('stores a blank village as null', () => {
    expect(EditListing.parse({ village: '   ' })).toEqual({ village: null });
  });
});

describe('SubmitVerification input', () => {
  it('rejects the same key for both photos', () => {
    const key = `private/verification/${USER}/a.jpg`;
    expect(SubmitVerification.safeParse({ frontKey: key, selfieKey: key }).success).toBe(false);
  });
});
