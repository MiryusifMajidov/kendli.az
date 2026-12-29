import { derivePrice, type PriceMode } from '@sifte/shared';
import type { ModerationMode } from '../config/env.js';
import { detectLang, type Lang } from '../translation/translation.logic.js';

/** Pure decisions for the users module, kept free of Nest and the database so they are unit-tested. */

export const VERIFICATION_MIN_ACCOUNT_AGE_DAYS = 30;
const DAY_MS = 24 * 3600 * 1000;
/** An hour short of the age at which the purge deletes unused ID photos (UNUSED_VERIFICATION_IMAGE_AGE_MS). */
export const VERIFICATION_UPLOAD_MAX_AGE_MS = 23 * 3600 * 1000;

/** "+994501234567" -> "+994 ** *** ** 67": enough for the owner to recognise, useless to a shoulder-surfer. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '*'.repeat(digits.length);
  const tail = digits.slice(-2);
  if (digits.startsWith('994') && digits.length === 12) return `+994 ** *** ** ${tail}`;
  return `${'*'.repeat(digits.length - 2)}${tail}`;
}

export function accountAgeOk(createdAt: Date, now: Date): boolean {
  return now.getTime() - createdAt.getTime() >= VERIFICATION_MIN_ACCOUNT_AGE_DAYS * DAY_MS;
}

export interface VerificationEligibility {
  phoneVerified: true;
  accountAgeOk: boolean;
  noUpheldReports: boolean;
}

export function verificationEligibility(createdAt: Date, hasUpheldReports: boolean, now: Date): VerificationEligibility {
  return { phoneVerified: true, accountAgeOk: accountAgeOk(createdAt, now), noUpheldReports: !hasUpheldReports };
}

export type VerificationRefusal =
  | 'already_verified'
  | 'verification_pending'
  | 'account_too_new'
  | 'has_upheld_reports';

/** Why a user may not submit a new ID verification request right now, or null if they may. */
export function verificationRefusal(input: {
  verifiedLevel: number;
  hasPendingRequest: boolean;
  eligibility: VerificationEligibility;
}): VerificationRefusal | null {
  if (input.verifiedLevel >= 2) return 'already_verified';
  if (input.hasPendingRequest) return 'verification_pending';
  if (!input.eligibility.accountAgeOk) return 'account_too_new';
  if (!input.eligibility.noUpheldReports) return 'has_upheld_reports';
  return null;
}

const SAFE_KEY = /^[A-Za-z0-9/_.-]+$/;

/** Upload keys must sit in the caller's own private verification folder, so nobody submits someone else's ID. */
export function isOwnVerificationKey(key: string, userId: string): boolean {
  const prefix = `private/verification/${userId}/`;
  return (
    key.startsWith(prefix) &&
    key.length > prefix.length &&
    SAFE_KEY.test(key) &&
    !key.split('/').some((part) => part === '..' || part === '.' || part === '')
  );
}

export type ListingStatus = 'pending' | 'active' | 'rejected' | 'sold' | 'archived';

export interface EditableListing {
  status: ListingStatus;
  title: string;
  description: string;
  priceTotalQ: number | null;
  /** Needed to allow a negotiable price, which only service listings may have. */
  category?: 'land' | 'machinery' | 'market' | 'service';
  dealType?: 'sale' | 'rent';
  unit?: string | null;
  /** Tell a cheaper price apart from a smaller quantity. */
  priceUnitQ?: number | null;
  quantity?: string | null;
}

export type EditPrice =
  | { mode: PriceMode; amountQ: number; quantity: number }
  /** "Razılaşma ilə": both prices become null; quantity is kept as sent (or left unchanged). */
  | { mode: 'negotiable'; quantity?: number };

export interface ListingEditInput {
  title?: string;
  description?: string;
  price?: EditPrice;
  dealType?: 'sale' | 'rent';
  village?: string | null;
  districtId?: number | null;
  /** The plot outline is stored in another table; it only matters here as a change. */
  boundaryChanged?: boolean;
}

export interface ListingEditPatch {
  title?: string;
  description?: string;
  lang?: Lang;
  priceTotalQ?: number | null;
  priceUnitQ?: number | null;
  priceMode?: 'total' | 'unit' | 'negotiable';
  quantity?: string;
  dealType?: 'sale' | 'rent';
  village?: string | null;
  districtId?: number | null;
  status?: 'pending';
}

/** Upper bound for any stored price (1 billion ₼ in qəpik), far inside both bigint and JS safe integers. */
export const MAX_PRICE_Q = 100_000_000_000;

export type ListingEditPlan =
  | { ok: false; code: 'listing_archived' | 'listing_sold' | 'invalid_price' | 'deal_type_unit_mismatch' }
  | { ok: true; patch: ListingEditPatch; priceDrop: { oldTotalQ: number; newTotalQ: number } | null };

/**
 * The edit form cannot change the unit, so a new deal type must fit the stored one: machinery is sold per
 * piece and rented per hour, day or month, and services are never rented.
 */
function dealTypeFits(current: EditableListing, dealType: 'sale' | 'rent'): boolean {
  if (dealType === current.dealType) return true;
  if (current.category === 'service') return dealType === 'sale';
  if (current.category === 'machinery') return (dealType === 'sale') === (current.unit === 'eded');
  return true;
}

/**
 * Turns an owner's edit into a column patch. Any change to a rejected listing sends it back to 'pending': the
 * owner was told to fix it and resend, and a moderator's removal is never undone without a new review. In 'pre'
 * moderation mode, text changes on a live listing do the same because they are what moderators review; in
 * 'post' mode it stays live (moderators review after the fact). Price and location edits never change the
 * status of a live listing. Sold listings stay public (comments, chat), so their text is frozen rather than
 * changed without review.
 * A price drop is only reported for active listings: nobody should be alerted about one they cannot buy.
 */
export function planListingEdit(
  current: EditableListing,
  input: ListingEditInput,
  moderationMode: ModerationMode,
): ListingEditPlan {
  if (current.status === 'archived') return { ok: false, code: 'listing_archived' };

  const patch: ListingEditPatch = {};
  let priceDrop: { oldTotalQ: number; newTotalQ: number } | null = null;

  if (input.title !== undefined && input.title !== current.title) patch.title = input.title;
  if (input.description !== undefined && input.description !== current.description) patch.description = input.description;
  const textChanged = patch.title !== undefined || patch.description !== undefined;
  if (textChanged && current.status === 'sold') return { ok: false, code: 'listing_sold' };

  if (textChanged) {
    patch.lang = detectLang(`${patch.title ?? current.title} ${patch.description ?? current.description}`);
  }

  if (input.dealType !== undefined && !dealTypeFits(current, input.dealType)) {
    return { ok: false, code: 'deal_type_unit_mismatch' };
  }
  if (input.dealType !== undefined) patch.dealType = input.dealType;
  if (input.village !== undefined) patch.village = input.village;
  if (input.districtId !== undefined) patch.districtId = input.districtId;

  if (input.price?.mode === 'negotiable') {
    if (current.category !== 'service') return { ok: false, code: 'invalid_price' };
    patch.priceTotalQ = null;
    patch.priceUnitQ = null;
    patch.priceMode = 'negotiable';
    if (input.price.quantity !== undefined) patch.quantity = String(input.price.quantity);
  } else if (input.price) {
    const derived = derivePrice(input.price);
    if (!derived || derived.totalQ > MAX_PRICE_Q || derived.unitQ > MAX_PRICE_Q) return { ok: false, code: 'invalid_price' };
    patch.priceTotalQ = derived.totalQ;
    patch.priceUnitQ = derived.unitQ;
    patch.priceMode = input.price.mode;
    patch.quantity = String(input.price.quantity);
    // Selling part of the stock lowers the total too; that is a drop only if the unit price fell as well.
    const onlyLessStock =
      current.priceUnitQ != null && Number(current.quantity) !== input.price.quantity && derived.unitQ >= current.priceUnitQ;
    if (current.status === 'active' && current.priceTotalQ !== null && derived.totalQ < current.priceTotalQ && !onlyLessStock) {
      priceDrop = { oldTotalQ: current.priceTotalQ, newTotalQ: derived.totalQ };
    }
  }

  const resubmitted = current.status === 'rejected' && (Object.keys(patch).length > 0 || input.boundaryChanged === true);
  if (resubmitted || (textChanged && current.status === 'active' && moderationMode === 'pre')) {
    patch.status = 'pending';
  }

  return { ok: true, patch, priceDrop };
}

/**
 * Only an approved (active) listing can become sold: sold listings stay public, so letting a pending or
 * rejected one jump there would skip moderation. Repeating the action on a sold listing is a no-op.
 */
export function markSoldDecision(status: ListingStatus): 'update' | 'noop' | 'listing_archived' | 'listing_not_active' {
  if (status === 'active') return 'update';
  if (status === 'sold') return 'noop';
  if (status === 'archived') return 'listing_archived';
  return 'listing_not_active';
}

/** Keyset cursor over (createdAt desc, id desc). */
export interface ListCursor {
  createdAt: Date;
  id: string;
}

export function encodeCursor(c: ListCursor): string {
  return Buffer.from(JSON.stringify({ t: c.createdAt.toISOString(), id: c.id })).toString('base64url');
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns null for anything that is not a cursor we issued, so tampering yields a 400 instead of a 500. */
export function decodeCursor(raw: string): ListCursor | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(raw, 'base64url').toString());
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { t, id } = parsed as { t?: unknown; id?: unknown };
    if (typeof t !== 'string' || typeof id !== 'string' || !UUID.test(id)) return null;
    const createdAt = new Date(t);
    return Number.isNaN(createdAt.getTime()) ? null : { createdAt, id };
  } catch {
    return null;
  }
}
