import { NextResponse, type NextRequest } from "next/server";
import { visitorIp } from "@/lib/visitor-ip";

const INTERNAL = process.env.INTERNAL_API_URL ?? "http://localhost:3000/api";
const ACCESS = "kd_at";
const REFRESH = "kd_rt";

function expiresSoon(token: string | undefined) {
  if (!token) return true;
  try {
    const { exp } = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return !exp || exp * 1000 - Date.now() < 60_000;
  } catch {
    return true;
  }
}

/** Keeps the short-lived access cookie fresh using the refresh cookie, before any page renders. */
export async function proxy(request: NextRequest) {
  const access = request.cookies.get(ACCESS)?.value;
  const refresh = request.cookies.get(REFRESH)?.value;
  if (!refresh || !expiresSoon(access)) return NextResponse.next();

  const ip = visitorIp(request.headers);
  const res = await fetch(`${INTERNAL}/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(ip ? { "x-forwarded-for": ip } : {}) },
    body: JSON.stringify({ refreshToken: refresh }),
  }).catch(() => null);

  const secure = request.nextUrl.protocol === "https:";
  if (!res?.ok) {
    const out = NextResponse.next();
    out.cookies.delete(ACCESS);
    if (res && res.status === 401) out.cookies.delete(REFRESH);
    return out;
  }
  const t = (await res.json()) as { accessToken: string; refreshToken: string; expiresIn: number };
  request.cookies.set(ACCESS, t.accessToken);
  request.cookies.set(REFRESH, t.refreshToken);
  const out = NextResponse.next({ request: { headers: request.headers } });
  out.cookies.set(ACCESS, t.accessToken, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: t.expiresIn });
  out.cookies.set(REFRESH, t.refreshToken, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 90 * 24 * 3600 });
  return out;
}

export const config = {
  matcher: ["/((?!_next/|images/|icons/|media/|api/|socket.io/|favicon.ico|icon.svg|apple-icon.png|manifest.webmanifest|robots.txt|sitemap.xml).*)"],
};
