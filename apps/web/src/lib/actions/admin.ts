"use server";

import { refresh } from "next/cache";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { getSession } from "@/lib/server/session";
import { ROLES, type Role } from "@/components/admin/users";

export type AdminResult<T = undefined> = { ok: true; data?: T } | { ok: false; code: string };

type Category = "land" | "machinery" | "market" | "service";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORIES: readonly Category[] = ["land", "machinery", "market", "service"];
const SLUG = /^[a-z0-9][a-z0-9_-]{1,47}$/;

const invalid = { ok: false, code: "validation_failed" } as const;

/** Runs one moderator call, turning API failures into codes the UI maps to friendly text. */
async function run<T>(call: () => Promise<T>): Promise<AdminResult<T>> {
  if (!(await getSession())) return { ok: false, code: "auth_required" };
  try {
    const data = await call();
    refresh();
    return { ok: true, data };
  } catch (e) {
    // Refresh on API errors too: "already decided" or a half-done create-and-move should show the current state.
    if (e instanceof ServerApiError) {
      refresh();
      return { ok: false, code: e.code };
    }
    return { ok: false, code: "network" };
  }
}

function cleanReason(reason: unknown, required: boolean): string | null | undefined {
  if (typeof reason !== "string") return required ? null : undefined;
  const r = reason.trim();
  if (r.length > 300) return null;
  if (!r) return required ? null : undefined;
  return r;
}

export async function approveListing(id: string): Promise<AdminResult> {
  if (!UUID.test(id)) return invalid;
  return run(() => serverApi(`/admin/listings/${id}/approve`, { method: "POST" }).then(() => undefined));
}

export async function rejectListing(id: string, reason: string): Promise<AdminResult> {
  const r = cleanReason(reason, true);
  if (!UUID.test(id) || !r) return invalid;
  return run(() => serverApi(`/admin/listings/${id}/reject`, { method: "POST", body: JSON.stringify({ reason: r }) }).then(() => undefined));
}

export async function decideReport(id: string, upheld: boolean): Promise<AdminResult> {
  if (!UUID.test(id) || typeof upheld !== "boolean") return invalid;
  return run(() => serverApi(`/admin/reports/${id}/decide`, { method: "POST", body: JSON.stringify({ upheld }) }).then(() => undefined));
}

/** Blocks an account (administrators only; the API checks the role). */
export async function blockAccount(userId: string): Promise<AdminResult> {
  if (!UUID.test(userId)) return invalid;
  return run(() => serverApi(`/admin/users/${userId}/block`, { method: "POST" }).then(() => undefined));
}

export async function unblockAccount(userId: string): Promise<AdminResult> {
  if (!UUID.test(userId)) return invalid;
  return run(() => serverApi(`/admin/users/${userId}/unblock`, { method: "POST" }).then(() => undefined));
}

/** Changes what an account may do in the panel (administrators only; the API checks the role). */
export async function setUserRole(userId: string, role: Role): Promise<AdminResult> {
  if (!UUID.test(userId) || !ROLES.includes(role)) return invalid;
  return run(() => serverApi(`/admin/users/${userId}/role`, { method: "POST", body: JSON.stringify({ role }) }).then(() => undefined));
}

export async function decideVerification(id: string, approved: boolean, reason?: string): Promise<AdminResult> {
  const r = cleanReason(reason, !approved);
  if (!UUID.test(id) || typeof approved !== "boolean" || r === null) return invalid;
  return run(() =>
    serverApi(`/admin/verifications/${id}/decide`, { method: "POST", body: JSON.stringify({ approved, reason: r }) }).then(() => undefined),
  );
}

export async function moveOtherGroup(category: Category, normalizedText: string, typeId: number): Promise<AdminResult<{ moved: number }>> {
  const text = typeof normalizedText === "string" ? normalizedText.trim() : "";
  if (!CATEGORIES.includes(category) || !text || text.length > 40 || !Number.isInteger(typeId) || typeId <= 0) return invalid;
  return run(() =>
    serverApi<{ moved: number }>("/admin/other-groups/move", {
      method: "POST",
      body: JSON.stringify({ category, normalizedText: text, typeId }),
    }),
  );
}

export interface NewTypeInput {
  category: Category;
  slug: string;
  nameAz: string;
  nameRu: string;
}

function cleanType(input: NewTypeInput): NewTypeInput | null {
  if (!input || !CATEGORIES.includes(input.category)) return null;
  const nameAz = String(input.nameAz ?? "").trim();
  const nameRu = String(input.nameRu ?? "").trim();
  const slug = String(input.slug ?? "").trim();
  if (!nameAz || nameAz.length > 60 || !nameRu || nameRu.length > 60 || !SLUG.test(slug)) return null;
  return { category: input.category, slug, nameAz, nameRu };
}

export async function createListingType(input: NewTypeInput): Promise<AdminResult<{ id: number }>> {
  const body = cleanType(input);
  if (!body) return invalid;
  return run(() => serverApi<{ id: number }>("/admin/listing-types", { method: "POST", body: JSON.stringify(body) }));
}

/** Creates a type and immediately re-files one "Digər" group into it. */
export async function createTypeAndMove(input: NewTypeInput, normalizedText: string): Promise<AdminResult<{ moved: number }>> {
  const body = cleanType(input);
  const text = typeof normalizedText === "string" ? normalizedText.trim() : "";
  if (!body || !text || text.length > 40) return invalid;
  return run(async () => {
    const created = await serverApi<{ id: number }>("/admin/listing-types", { method: "POST", body: JSON.stringify(body) });
    return serverApi<{ moved: number }>("/admin/other-groups/move", {
      method: "POST",
      body: JSON.stringify({ category: body.category, normalizedText: text, typeId: created.id }),
    });
  });
}
