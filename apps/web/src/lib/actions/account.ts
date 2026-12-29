"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { ACCESS_COOKIE, REFRESH_COOKIE, getSession } from "@/lib/server/session";
import { isSessionOver, serverApi, ServerApiError } from "@/lib/server/api";
import { LANG_COOKIE } from "@/i18n";

export type Fail = { ok: false; code: string; retryAfter?: number; attemptsLeft?: number };
export type Result<T = object> = ({ ok: true } & T) | Fail;

/** Cookie the root layout reads to scale the base font (see "needs" in the account report). */
const FONT_COOKIE = "kd_fs";
export type FontScale = 1 | 1.15 | 1.3;
const FONT_SCALES: readonly number[] = [1, 1.15, 1.3];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YEAR = 365 * 24 * 3600;
const secure = process.env.PUBLIC_WEB_URL?.startsWith("https://") ?? false;

function fail(e: unknown): Fail {
  if (e instanceof ServerApiError) {
    const b = (e.body ?? {}) as { retryAfter?: number; attemptsLeft?: number };
    // The auth guard and the rate limiter answer without a { code } body.
    const code =
      e.code !== "unknown" ? e.code : e.status === 401 ? "auth_required" : e.status === 429 ? "too_many_requests" : "unknown";
    return { ok: false, code, retryAfter: b.retryAfter, attemptsLeft: b.attemptsLeft };
  }
  return { ok: false, code: "network" };
}

async function signedIn(): Promise<boolean> {
  return (await getSession()) !== null;
}

function isImage(v: FormDataEntryValue | null): v is File {
  return typeof v === "object" && v !== null && v.size > 0 && v.size <= 10 * 1024 * 1024 && v.type.startsWith("image/");
}

/* ---------------- Login ---------------- */

/** Like requestCode in auth.ts, but also returns the API's resend countdown for the code screen. */
export async function sendLoginCode(phone: string, channel: "sms" | "whatsapp"): Promise<Result<{ resendIn: number }>> {
  const digits = String(phone).replace(/\D/g, "").slice(-9);
  if (digits.length !== 9) return { ok: false, code: "phone_invalid" };
  if (channel !== "sms" && channel !== "whatsapp") return { ok: false, code: "validation_failed" };
  try {
    const r = await serverApi<{ expiresIn: number; resendIn: number }>("/auth/otp/request", {
      method: "POST",
      body: JSON.stringify({ phone: `+994${digits}`, channel }),
      auth: false,
    });
    return { ok: true, resendIn: Number(r?.resendIn) || 60 };
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- Profile & settings ---------------- */

export async function uploadAvatar(form: FormData): Promise<Result<{ avatarUrl: string }>> {
  const file = form.get("avatar");
  if (!isImage(file)) return { ok: false, code: "unsupported_media_type" };
  const body = new FormData();
  body.append("avatar", file, file.name || "avatar.jpg");
  try {
    const r = await serverApi<{ avatarUrl: string }>("/media/avatar", { method: "POST", body });
    refresh();
    return { ok: true, avatarUrl: r.avatarUrl };
  } catch (e) {
    return fail(e);
  }
}

export async function updateName(name: string): Promise<Result> {
  const clean = String(name).trim();
  if (clean.length < 1 || clean.length > 80) return { ok: false, code: "validation_failed" };
  try {
    await serverApi("/me", { method: "PATCH", body: JSON.stringify({ name: clean }) });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setLanguage(lang: "az" | "ru"): Promise<Result> {
  const value = lang === "ru" ? "ru" : "az";
  (await cookies()).set(LANG_COOKIE, value, { sameSite: "lax", secure, path: "/", maxAge: YEAR });
  if (await signedIn()) {
    // The cookie already switched the site; the profile copy only drives push/SMS language.
    await serverApi("/me", { method: "PATCH", body: JSON.stringify({ lang: value }) }).catch(() => undefined);
  }
  refresh();
  return { ok: true };
}

export async function setFontScale(scale: number): Promise<Result> {
  if (!FONT_SCALES.includes(scale)) return { ok: false, code: "validation_failed" };
  (await cookies()).set(FONT_COOKIE, String(scale), { sameSite: "lax", secure, path: "/", maxAge: YEAR });
  if (await signedIn()) {
    try {
      await serverApi("/me", { method: "PATCH", body: JSON.stringify({ fontScale: scale }) });
    } catch (e) {
      return fail(e);
    }
  }
  refresh();
  return { ok: true };
}

const NOTIFICATION_TYPES = [
  "listing_approved", "listing_rejected", "listing_moved", "comment", "message",
  "price_dropped", "promotion_expiring", "payment_succeeded", "verification", "saved_search",
] as const;

export async function setNotificationPref(type: string, enabled: boolean): Promise<Result> {
  if (!(NOTIFICATION_TYPES as readonly string[]).includes(type)) return { ok: false, code: "validation_failed" };
  try {
    await serverApi("/me/notification-prefs", { method: "PUT", body: JSON.stringify({ type, enabled: Boolean(enabled) }) });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Ends every session of the account, this one included. */
export async function logoutAll(): Promise<Fail> {
  try {
    await serverApi("/auth/logout-all", { method: "POST" });
  } catch (e) {
    // A session that is already over (ended from another device) only needs its cookies removed.
    if (!isSessionOver(e)) return fail(e);
  }
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  redirect("/");
}

export async function deleteAccount(): Promise<Fail> {
  try {
    await serverApi("/me", { method: "DELETE" });
  } catch (e) {
    return fail(e);
  }
  const jar = await cookies();
  const rt = jar.get(REFRESH_COOKIE)?.value;
  if (rt) await serverApi("/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken: rt }), auth: false }).catch(() => undefined);
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  redirect("/");
}

/* ---------------- My listings ---------------- */

export interface EditListingInput {
  title?: string;
  description?: string;
  dealType?: "sale" | "rent";
  price?: { mode: "total" | "unit"; amountQ: number; quantity: number };
}

export async function editListing(id: string, input: EditListingInput): Promise<Result<{ status: string }>> {
  if (!UUID.test(id)) return { ok: false, code: "listing_not_found" };
  const body: Record<string, unknown> = {};
  if (input.title !== undefined) {
    const title = String(input.title).trim();
    if (title.length < 3 || title.length > 60) return { ok: false, code: "validation_failed" };
    body.title = title;
  }
  if (input.description !== undefined) {
    const description = String(input.description).trim();
    if (description.length > 1000) return { ok: false, code: "validation_failed" };
    body.description = description;
  }
  if (input.dealType !== undefined) {
    if (input.dealType !== "sale" && input.dealType !== "rent") return { ok: false, code: "validation_failed" };
    body.dealType = input.dealType;
  }
  if (input.price) {
    const { mode, amountQ, quantity } = input.price;
    if ((mode !== "total" && mode !== "unit") || !Number.isInteger(amountQ) || amountQ <= 0 || !(quantity > 0)) {
      return { ok: false, code: "invalid_price" };
    }
    body.priceMode = mode;
    body.amountQ = amountQ;
    body.quantity = Math.round(quantity * 1000) / 1000;
  }
  if (Object.keys(body).length === 0) return { ok: false, code: "validation_failed" };
  try {
    const r = await serverApi<{ status: string }>(`/listings/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    refresh();
    return { ok: true, status: r.status };
  } catch (e) {
    return fail(e);
  }
}

export async function markListingSold(id: string): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, code: "listing_not_found" };
  try {
    await serverApi(`/listings/${id}/sold`, { method: "POST" });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteListing(id: string): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, code: "listing_not_found" };
  try {
    await serverApi(`/listings/${id}`, { method: "DELETE" });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const TEST_CHECKOUT = /^\/api\/payments\/test\/([0-9a-f-]{36})\/confirm$/i;

/**
 * Buys a bump/VIP. The test provider's checkout URL is the confirm endpoint itself, so it is called
 * here with the user's token; a real provider's URL is handed back for the browser to open.
 */
export async function buyPromotion(id: string, type: "bump" | "vip7" | "vip30"): Promise<Result<{ paid: true } | { checkoutUrl: string }>> {
  if (!UUID.test(id)) return { ok: false, code: "listing_not_found" };
  if (type !== "bump" && type !== "vip7" && type !== "vip30") return { ok: false, code: "validation_failed" };
  try {
    const r = await serverApi<{ paymentId: string; amountQ: number; checkoutUrl: string }>(`/listings/${id}/promotions`, {
      method: "POST",
      body: JSON.stringify({ type }),
    });
    const test = TEST_CHECKOUT.exec(r.checkoutUrl);
    if (test && test[1] === r.paymentId) {
      await serverApi(`/payments/test/${r.paymentId}/confirm`, { method: "POST" });
      refresh();
      return { ok: true, paid: true };
    }
    let url: URL;
    try {
      url = new URL(r.checkoutUrl);
    } catch {
      return { ok: false, code: "unknown" };
    }
    if (url.protocol !== "https:") return { ok: false, code: "unknown" };
    return { ok: true, checkoutUrl: url.toString() };
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- Verification ---------------- */

export async function submitVerification(form: FormData): Promise<Result> {
  const front = form.get("front");
  const selfie = form.get("selfie");
  if (!isImage(front) || !isImage(selfie)) return { ok: false, code: "verification_files_required" };
  const body = new FormData();
  body.append("front", front, front.name || "front.jpg");
  body.append("selfie", selfie, selfie.name || "selfie.jpg");
  try {
    const keys = await serverApi<{ frontKey: string; selfieKey: string }>("/media/verification", { method: "POST", body });
    await serverApi("/me/verification", { method: "POST", body: JSON.stringify(keys) });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* ---------------- Reports ---------------- */

const REPORT_REASONS = ["fraud", "fake", "offensive", "other"] as const;

export async function reportSeller(userId: string, reason: string, note: string): Promise<Result> {
  if (!UUID.test(userId)) return { ok: false, code: "target_not_found" };
  if (!(REPORT_REASONS as readonly string[]).includes(reason)) return { ok: false, code: "validation_failed" };
  if (!(await signedIn())) return { ok: false, code: "auth_required" };
  const text = String(note ?? "").trim().slice(0, 500);
  try {
    await serverApi("/reports", {
      method: "POST",
      body: JSON.stringify({ targetType: "user", targetId: userId, reason, ...(text ? { note: text } : {}) }),
    });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
