/** Browsers built into Facebook, Instagram and other apps, where Google refuses to sign anyone in. */
export function isInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|; wv\)/.test(userAgent);
}

/** Android link that opens the page in Chrome; null elsewhere. Some apps block it, so it is never the only way out. */
export function chromeLink(userAgent: string, href: string): string | null {
  if (!/Android/.test(userAgent)) return null;
  const url = new URL(href);
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.slice(0, -1)};package=com.android.chrome;end`;
}
