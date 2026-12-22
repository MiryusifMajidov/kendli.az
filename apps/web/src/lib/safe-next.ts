/**
 * Only same-site paths: "/x" but not "//evil.com", "/\evil.com" or "/\t/evil.com" (browsers drop tabs and
 * newlines, turning that into "//evil.com"). The login page itself is refused so a signed-in visitor
 * is not redirected back here in a loop. Server actions must call this too: their arguments come from the client.
 */
export function safeNext(raw: unknown): string {
  const v: unknown = Array.isArray(raw) ? raw[0] : raw;
  if (typeof v !== "string" || v.length > 300 || !/^\/(?![/\\])[^\s\\\x00-\x1f\x7f]*$/.test(v) || /^\/giris(?:[/?#]|$)/.test(v)) return "/kabinet";
  // searchParams arrive decoded: re-encode non-ASCII (e.g. "/kabinet/elan/…/one-cixar") so the redirect
  // Location header stays valid ASCII. Existing %-escapes are left as they are.
  return v.replace(/[^\x20-\x7e]+/g, (m) => encodeURIComponent(m));
}
