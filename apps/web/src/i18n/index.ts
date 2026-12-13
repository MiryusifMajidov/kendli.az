import "server-only";
import { cookies } from "next/headers";

export type Lang = "az" | "ru";
export const LANG_COOKIE = "kd_lang";

/** Each feature keeps its own dictionary file: `export const dict = { az: {...}, ru: {...} } satisfies Dictionary`. */
export type Dictionary<K extends string = string> = Record<Lang, Record<K, string>>;

export async function getLang(): Promise<Lang> {
  return (await cookies()).get(LANG_COOKIE)?.value === "ru" ? "ru" : "az";
}

/** Returns the strings of one feature dictionary in the visitor's language. */
export async function t<K extends string>(dict: Dictionary<K>): Promise<Record<K, string>> {
  return dict[await getLang()];
}
