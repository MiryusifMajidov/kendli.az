"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_COOKIE, getSession, REFRESH_COOKIE, SUGGESTED_NAME_COOKIE } from "@/lib/server/session";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { safeNext } from "@/lib/safe-next";
import { getLang } from "@/i18n";

interface Tokens { accessToken: string; refreshToken: string; expiresIn: number; isNewUser?: boolean }

const secure = process.env.PUBLIC_WEB_URL?.startsWith("https://") ?? false;

export async function setSessionCookies(t: Tokens) {
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, t.accessToken, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: t.expiresIn });
  jar.set(REFRESH_COOKIE, t.refreshToken, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 90 * 24 * 3600 });
}

export type ActionResult = { ok: true } | { ok: false; code: string; retryAfter?: number; attemptsLeft?: number };

export async function requestCode(phone: string, channel: "sms" | "whatsapp"): Promise<ActionResult> {
  try {
    await serverApi("/auth/otp/request", { method: "POST", body: JSON.stringify({ phone, channel }), auth: false });
    return { ok: true };
  } catch (e) {
    if (e instanceof ServerApiError) {
      const b = e.body as { retryAfter?: number };
      return { ok: false, code: e.code, retryAfter: b.retryAfter };
    }
    return { ok: false, code: "network" };
  }
}

export async function verifyCode(phone: string, code: string, next: string): Promise<ActionResult> {
  let tokens: Tokens;
  try {
    tokens = await serverApi<Tokens>("/auth/otp/verify", { method: "POST", body: JSON.stringify({ phone, code }), auth: false });
  } catch (e) {
    if (e instanceof ServerApiError) return { ok: false, code: e.code, attemptsLeft: (e.body as { attemptsLeft?: number }).attemptsLeft };
    return { ok: false, code: "network" };
  }
  await setSessionCookies(tokens);
  redirect(safeNext(next));
}

/** The guard and the rate limiter answer without a { code } body. */
function failCode(e: unknown): string {
  if (!(e instanceof ServerApiError)) return "network";
  if (e.code !== "unknown") return e.code;
  return e.status === 401 ? "auth_required" : e.status === 429 ? "too_many_requests" : "unknown";
}

/** Signs in with the ID token from Google's button. New users go through the name step first. */
export async function loginWithGoogle(idToken: string, next: string): Promise<ActionResult> {
  if (typeof idToken !== "string" || idToken.length < 20 || idToken.length > 4096) return { ok: false, code: "google_token_invalid" };
  let r: Tokens & { suggestedName: string | null };
  try {
    r = await serverApi("/auth/google", { method: "POST", body: JSON.stringify({ idToken }), auth: false });
  } catch (e) {
    return { ok: false, code: failCode(e) };
  }
  await setSessionCookies(r);
  const target = safeNext(next);
  if (!r.isNewUser) redirect(target);
  if (r.suggestedName) {
    // In a cookie rather than the address: a name does not belong in browser history or server logs.
    (await cookies()).set(SUGGESTED_NAME_COOKIE, r.suggestedName, { httpOnly: true, sameSite: "lax", secure, path: "/giris", maxAge: 600 });
  }
  redirect(`/giris/ad?next=${encodeURIComponent(target)}`);
}

/** Saves the public name chosen in the name step, with the language used so far (it drives notifications), and goes on to where the user was heading. */
export async function saveFirstName(name: string, next: string): Promise<ActionResult> {
  const clean = String(name).trim();
  if (clean.length < 1 || clean.length > 80) return { ok: false, code: "validation_failed" };
  if (!(await getSession())) return { ok: false, code: "auth_required" };
  try {
    await serverApi("/me", { method: "PATCH", body: JSON.stringify({ name: clean, lang: await getLang() }) });
  } catch (e) {
    return { ok: false, code: failCode(e) };
  }
  (await cookies()).delete({ name: SUGGESTED_NAME_COOKIE, path: "/giris" });
  redirect(safeNext(next));
}

export async function logout() {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;
  if (refreshToken) await serverApi("/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }), auth: false }).catch(() => undefined);
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  redirect("/");
}
