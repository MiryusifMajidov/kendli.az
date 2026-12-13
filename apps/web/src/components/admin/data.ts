import "server-only";
import { cache } from "react";
import { serverApi } from "@/lib/server/api";
import { requireSession } from "@/lib/server/session";
import type { AdminStrings } from "@/i18n/admin";

export type Category = "land" | "machinery" | "market" | "service";
export const CATEGORIES: Category[] = ["land", "machinery", "market", "service"];

export interface AdminMe {
  id: string;
  name: string | null;
  role: "user" | "moderator" | "admin";
}

export interface ListingType {
  id: number;
  category: Category;
  slug: string;
  nameAz: string;
  nameRu: string;
  isOther: boolean;
  sort: number;
  isActive: boolean;
}

export interface District {
  id: number;
  name: string;
}

/** One request-scoped /me call shared by the layout gate and the pages. */
export const getAdminMe = cache(() => serverApi<AdminMe>("/me"));

export const getListingTypes = cache((category?: Category) =>
  serverApi<ListingType[]>(`/listing-types${category ? `?category=${category}` : ""}`, { auth: false }),
);

export const getDistricts = cache((lang: "az" | "ru") =>
  serverApi<District[]>(`/geo/districts?lang=${lang}`, { auth: false }).catch(() => [] as District[]),
);

export function isStaff(me: AdminMe) {
  return me.role === "moderator" || me.role === "admin";
}

/**
 * Per-page role check. A layout does not gate the segments under it (they render on their own and the
 * layout is not re-run on client navigation), so every admin page calls this before loading data.
 * Returns null for non-staff; the layout shows the 403 screen in that case.
 */
export const getStaff = cache(async (): Promise<AdminMe | null> => {
  await requireSession("/admin");
  const me = await getAdminMe().catch(() => null);
  return me && isStaff(me) ? me : null;
});

export function categoryLabel(s: AdminStrings, c: string): string {
  const map: Record<string, string> = { land: s.catLand, machinery: s.catMachinery, market: s.catMarket, service: s.catService };
  return map[c] ?? c;
}

export function parseCategory(v: string | string[] | undefined): Category {
  return typeof v === "string" && (CATEGORIES as string[]).includes(v) ? (v as Category) : "land";
}

export function parseCursor(v: string | string[] | undefined): string | undefined {
  return typeof v === "string" && v.length > 0 && v.length <= 200 ? v : undefined;
}

export function formatDate(iso: string, lang: "az" | "ru", withTime = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "ru" ? "ru-RU" : "az-AZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Baku",
  }).format(d);
}
