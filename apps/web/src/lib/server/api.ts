import "server-only";
import { getSession } from "./session";

const INTERNAL = process.env.INTERNAL_API_URL ?? "http://localhost:3000/api";

export class ServerApiError extends Error {
  constructor(public status: number, public code: string, public body: unknown) {
    super(`${status} ${code}`);
  }
}

/** Calls the API from server components and server actions, attaching the user's token when signed in. */
export async function serverApi<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const session = init.auth === false ? null : await getSession();
  const headers = new Headers(init.headers);
  if (session) headers.set("authorization", `Bearer ${session.accessToken}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) headers.set("content-type", "application/json");
  const res = await fetch(`${INTERNAL}${path}`, { ...init, headers, cache: "no-store" });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ServerApiError(res.status, (body as { code?: string }).code ?? "unknown", body);
  return body as T;
}
