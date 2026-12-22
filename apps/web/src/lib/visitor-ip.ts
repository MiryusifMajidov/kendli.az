/**
 * The visitor's address as seen by Caddy. The API rate-limits per IP and trusts one proxy hop, so every
 * server-side call must pass this on; otherwise all visitors share the web server's own limit.
 * The last entry is the one our own proxy added; earlier ones can be made up by the client.
 */
export function visitorIp(h: Headers): string | null {
  return h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || h.get("x-real-ip") || null;
}
