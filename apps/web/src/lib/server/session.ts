import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const ACCESS_COOKIE = "kd_at";
export const REFRESH_COOKIE = "kd_rt";
/** Google name of a brand-new user, kept only until the name step (/giris/ad) is done. */
export const SUGGESTED_NAME_COOKIE = "kd_sn";

export interface Session {
  accessToken: string;
  userId: string;
}

/** Reads the access token cookie. proxy.ts refreshes it before render, so it is fresh when present. */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { sub?: string; exp?: number };
    if (!claims.sub || (claims.exp && claims.exp * 1000 < Date.now())) return null;
    return { accessToken: token, userId: claims.sub };
  } catch {
    return null;
  }
}

/** For pages that need a signed-in user: sends guests to the login page and back afterwards. */
export async function requireSession(next: string): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(`/giris?next=${encodeURIComponent(next)}`);
  return session;
}
