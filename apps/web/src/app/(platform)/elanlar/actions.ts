"use server";

import { refresh } from "next/cache";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { getSession } from "@/lib/server/session";
import { apiFilters, parseFilters } from "@/components/browse/params";

export type SavedSearchResult = { ok: true } | { ok: false; code: string };

function failure(e: unknown): SavedSearchResult {
  if (e instanceof ServerApiError) return { ok: false, code: e.status === 401 ? "unauthorized" : e.code };
  return { ok: false, code: "network" };
}

/** Saves the current browse filters. The query string is re-parsed here, never trusted as-is. */
export async function saveSearch(queryString: string, label: string): Promise<SavedSearchResult> {
  if (!(await getSession())) return { ok: false, code: "unauthorized" };
  if (typeof queryString !== "string" || queryString.length > 1000) return { ok: false, code: "validation_failed" };
  const filters = parseFilters(new URLSearchParams(queryString));
  const cleanLabel = (typeof label === "string" ? label : "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (!cleanLabel) return { ok: false, code: "validation_failed" };
  try {
    await serverApi("/me/saved-searches", { method: "POST", body: JSON.stringify({ label: cleanLabel, query: apiFilters(filters) }) });
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function deleteSavedSearch(id: string): Promise<SavedSearchResult> {
  if (!(await getSession())) return { ok: false, code: "unauthorized" };
  if (typeof id !== "string" || !UUID.test(id)) return { ok: false, code: "saved_search_not_found" };
  try {
    await serverApi(`/me/saved-searches/${id}`, { method: "DELETE" });
  } catch (e) {
    const r = failure(e);
    if (r.ok || r.code !== "saved_search_not_found") return r;
  }
  refresh();
  return { ok: true };
}
