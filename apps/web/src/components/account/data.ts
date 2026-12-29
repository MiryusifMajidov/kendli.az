import "server-only";
import { notFound, redirect } from "next/navigation";
import { isSessionOver, serverApi, ServerApiError } from "@/lib/server/api";
import { getLang, t } from "@/i18n";
import { account, accountErrors } from "@/i18n/account";
import type { MeDto, VerificationDto } from "./types";

/** Strings, language and the signed-in profile used by every account screen. */
export async function loadAccount() {
  const [s, errors, lang, me, verification] = await Promise.all([
    t(account),
    t(accountErrors),
    getLang(),
    serverApi<MeDto>("/me").catch(endSessionOn),
    serverApi<VerificationDto>("/me/verification").catch(() => null),
  ]);
  return { s, errors, lang, me, verification };
}

/** A session the API no longer accepts is closed by /session/end (cookies cannot be deleted while rendering). */
export function endSessionOn(e: unknown): never {
  if (isSessionOver(e)) redirect("/session/end");
  throw e;
}

/** 404 (and 400 for a malformed id / 403 for someone else's listing) become the not-found page. */
export function notFoundOn(e: unknown): never {
  if (isSessionOver(e)) redirect("/session/end");
  if (e instanceof ServerApiError && [400, 403, 404].includes(e.status)) notFound();
  throw e;
}
