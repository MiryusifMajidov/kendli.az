"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/lib/server/session";
import { serverApi, ServerApiError } from "@/lib/server/api";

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
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/elanlar");
}

export async function logout() {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;
  if (refreshToken) await serverApi("/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }), auth: false }).catch(() => undefined);
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
  redirect("/");
}
