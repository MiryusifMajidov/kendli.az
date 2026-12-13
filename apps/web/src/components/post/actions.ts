"use server";

import { revalidatePath } from "next/cache";
import { serverApi, ServerApiError } from "@/lib/server/api";
import { getSession } from "@/lib/server/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type BoundaryResult = { ok: true } | { ok: false; code: string; reason?: string };

/**
 * Saves the plot outline drawn in the post wizard (PATCH /listings/:id { boundary }).
 * Sent right after the listing is created; the API closes the ring and checks it again.
 */
export async function saveListingBoundary(listingId: string, boundary: unknown): Promise<BoundaryResult> {
  if (!UUID.test(listingId)) return { ok: false, code: "listing_not_found" };
  if (!(await getSession())) return { ok: false, code: "auth_required" };
  if (
    !Array.isArray(boundary) ||
    boundary.length > 201 ||
    !boundary.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === "number" && Number.isFinite(n)))
  ) {
    return { ok: false, code: "invalid_boundary", reason: "too_few_points" };
  }
  const ring = (boundary as [number, number][]).map(([lng, lat]) => [lng, lat]);
  try {
    await serverApi(`/listings/${listingId}`, { method: "PATCH", body: JSON.stringify({ boundary: ring }) });
    return { ok: true };
  } catch (e) {
    if (e instanceof ServerApiError) {
      const reason = (e.body as { reason?: unknown } | null)?.reason;
      if (e.status === 429 && e.code === "unknown") return { ok: false, code: "rate_limited" };
      return { ok: false, code: e.code, reason: typeof reason === "string" ? reason : undefined };
    }
    return { ok: false, code: "network" };
  }
}

/**
 * Listings go live at once, so after a post or an edit every page that lists them must show fresh data,
 * including pages the browser has already prefetched or visited.
 */
export async function listingChanged(listingId: string): Promise<void> {
  if (UUID.test(listingId)) revalidatePath(`/elan/${listingId}`);
  revalidatePath("/kabinet");
  revalidatePath("/kesf");
  revalidatePath("/elanlar");
}
