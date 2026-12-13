"use server";

import { revealContact } from "@/components/listing/actions";
import { UUID_RE } from "@/components/listing/format";
import type { ListingFull, Result } from "@/components/listing/types";
import { serverApi } from "@/lib/server/api";

/**
 * Phone of the seller for the "Zəng et" button of a chat thread. Goes through POST /listings/:id/contact
 * (rate-limited, counted as a phone click), like the button on the listing page. The API only reveals
 * sellers' numbers, so when the other party is the buyer this answers `not_seller` instead.
 */
export async function callSellerPhone(listingId: string, otherUserId: string): Promise<Result<{ phone: string }>> {
  if (!UUID_RE.test(listingId) || typeof otherUserId !== "string") return { ok: false, code: "unknown" };
  // Fail closed: without the listing we cannot tell who the seller is, and the contact endpoint would
  // hand a seller their own number.
  const full = await serverApi<ListingFull>(`/listings/${listingId}/full`).catch(() => null);
  if (!full) return { ok: false, code: "listing_not_found" };
  if (full.seller.id !== otherUserId) return { ok: false, code: "not_seller" };
  const r = await revealContact(listingId, "phone");
  return r.ok ? { ok: true, phone: r.phone } : r;
}
