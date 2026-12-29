"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { LANG_COOKIE } from "@/i18n";
import { serverApi } from "@/lib/server/api";
import { getSession } from "@/lib/server/session";

const YEAR = 60 * 60 * 24 * 365;
const secure = process.env.PUBLIC_WEB_URL?.startsWith("https://") ?? false;

/** Footer language switch. The cookie stays readable by scripts so the client error page can pick its language. */
export async function switchLanguage(formData: FormData): Promise<void> {
  const value = formData.get("lang") === "ru" ? "ru" : "az";
  (await cookies()).set(LANG_COOKIE, value, { sameSite: "lax", secure, path: "/", maxAge: YEAR });
  // The profile copy drives the language of notifications; the cookie alone already switched the site.
  if (await getSession()) await serverApi("/me", { method: "PATCH", body: JSON.stringify({ lang: value }) }).catch(() => undefined);
  refresh();
}
