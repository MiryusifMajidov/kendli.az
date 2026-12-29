import "server-only";
import { headers as requestHeaders } from "next/headers";
import { visitorIp } from "@/lib/visitor-ip";
import { getSession } from "./session";

const INTERNAL = process.env.INTERNAL_API_URL ?? "http://localhost:3000/api";

export class ServerApiError extends Error {
  constructor(public status: number, public code: string, public body: unknown) {
    super(`${status} ${code}`);
  }
}

/** The account behind the session was deleted or blocked, or its token is no longer accepted. */
export function isSessionOver(e: unknown): boolean {
  return e instanceof ServerApiError && (e.status === 401 || (e.status === 403 && e.code === "account_blocked"));
}

/**
 * Calls the API from server components and server actions, attaching the visitor's address and, when signed in,
 * the user's token. Inside "use cache" there is no visitor: pass `auth: false, visitor: false` there.
 */
export async function serverApi<T>(path: string, { auth, visitor, ...init }: RequestInit & { auth?: boolean; visitor?: boolean } = {}): Promise<T> {
  const session = auth === false ? null : await getSession();
  const headers = new Headers(init.headers);
  const ip = visitor === false ? null : visitorIp(await requestHeaders());
  if (ip) headers.set("x-forwarded-for", ip);
  if (session) headers.set("authorization", `Bearer ${session.accessToken}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) headers.set("content-type", "application/json");
  const res = await fetch(`${INTERNAL}${path}`, { ...init, headers, cache: "no-store" });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ServerApiError(res.status, (body as { code?: string }).code ?? "unknown", body);
  return body as T;
}
