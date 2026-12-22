/** Public origin of the web app; matches metadataBase in the root layout. */
export const SITE_URL = (process.env.PUBLIC_WEB_URL ?? "http://localhost:3001").replace(/\/+$/, "");

/** Public contact address, read when the page is rendered. Without it the contact section is left out. */
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL || null;

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Information pages, in footer/side-nav order. Labels come from the marketing dictionary. */
export const INFO_PAGES = [
  { href: "/haqqimizda", key: "about" },
  { href: "/qaydalar", key: "rules" },
  { href: "/mexfilik", key: "privacy" },
  { href: "/hesab-silme", key: "deletion" },
  { href: "/komek", key: "help" },
] as const;

export type InfoPageKey = (typeof INFO_PAGES)[number]["key"];
