import { getSession } from "@/lib/server/session";
import { visitorIp } from "@/lib/visitor-ip";

const INTERNAL = process.env.INTERNAL_API_URL ?? "http://localhost:3000/api";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIDES = new Set(["front", "selfie"]);

const PRIVATE_HEADERS = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
} as const;

/**
 * Same-origin proxy for private ID photos. The browser sends only its httpOnly cookie; the access token
 * is attached here on the server and never reaches page code. The API checks the moderator role.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string; which: string }> }) {
  const { id, which } = await ctx.params;
  if (!UUID.test(id) || !SIDES.has(which)) return new Response(null, { status: 404, headers: PRIVATE_HEADERS });

  const session = await getSession();
  if (!session) return new Response(null, { status: 401, headers: PRIVATE_HEADERS });

  const ip = visitorIp(req.headers);
  const upstream = await fetch(`${INTERNAL}/admin/verifications/${id}/images/${which}`, {
    headers: { authorization: `Bearer ${session.accessToken}`, ...(ip ? { "x-forwarded-for": ip } : {}) },
    cache: "no-store",
  }).catch(() => null);

  if (!upstream) return new Response(null, { status: 502, headers: PRIVATE_HEADERS });
  if (!upstream.ok || !upstream.body) {
    await upstream.body?.cancel();
    const status = upstream.status === 401 || upstream.status === 403 || upstream.status === 404 ? upstream.status : 502;
    return new Response(null, { status, headers: PRIVATE_HEADERS });
  }

  const headers = new Headers({ ...PRIVATE_HEADERS, "content-type": "image/webp", "content-disposition": "inline" });
  const length = upstream.headers.get("content-length");
  if (length) headers.set("content-length", length);
  return new Response(upstream.body, { status: 200, headers });
}
