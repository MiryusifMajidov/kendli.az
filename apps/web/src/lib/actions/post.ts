"use server";

import { UNITS } from "@sifte/shared";
import { getSession } from "@/lib/server/session";
import { serverApi, ServerApiError } from "@/lib/server/api";
import type { CreateListingPayload } from "@/components/post/model";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CATEGORY_UNITS: Record<CreateListingPayload["category"], readonly string[]> = {
  land: UNITS.land,
  machinery: ["eded", ...UNITS.machineryRent],
  market: [...UNITS.product, ...UNITS.animal],
  service: UNITS.service,
};
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

function failure(e: unknown): { ok: false; code: string } {
  if (e instanceof ServerApiError) return { ok: false, code: e.status === 429 && e.code === "unknown" ? "rate_limited" : e.code };
  return { ok: false, code: "network" };
}

const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const bool = (v: unknown) => (typeof v === "boolean" ? v : undefined);
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

/**
 * Keeps only the fields POST /listings knows, with the right primitive types.
 * The API validates the values in full; this stops arbitrary client data from being forwarded.
 */
function sanitize(input: unknown): CreateListingPayload | null {
  const i = obj(input);
  const category = i.category;
  if (category !== "land" && category !== "machinery" && category !== "market" && category !== "service") return null;
  const unit = str(i.unit, 10);
  const amountQ = num(i.amountQ);
  const quantity = num(i.quantity);
  const title = str(i.title, 60);
  // Only services may be posted without a price.
  const negotiable = category === "service" && i.priceMode === "negotiable";
  const priced = !!amountQ && Number.isInteger(amountQ) && amountQ > 0 && !!quantity && quantity > 0;
  if (!unit || !CATEGORY_UNITS[category].includes(unit) || !(negotiable || priced) || !title) return null;
  const loc = obj(i.location);
  const lat = num(loc.lat);
  const lng = num(loc.lng);
  const clientId = str(i.clientId, 36);
  const out: CreateListingPayload = {
    clientId: clientId && UUID.test(clientId) ? clientId : undefined,
    category,
    dealType: i.dealType === "rent" ? "rent" : "sale",
    title,
    description: str(i.description, 1000) ?? "",
    typeId: num(i.typeId),
    otherText: str(i.otherText, 40),
    priceMode: negotiable ? "negotiable" : i.priceMode === "unit" ? "unit" : "total",
    amountQ: negotiable ? undefined : amountQ,
    quantity: negotiable ? undefined : quantity,
    unit,
    districtId: num(i.districtId),
    village: str(i.village, 80),
    location: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
  };
  if (category === "land") {
    const l = obj(i.land);
    out.land = { hasWater: !!l.hasWater, hasDocument: !!l.hasDocument, nearRoad: !!l.nearRoad, hasPower: !!l.hasPower };
  } else if (category === "machinery") {
    const m = obj(i.machinery);
    const condition = m.condition === "new" || m.condition === "used" || m.condition === "repair" ? m.condition : undefined;
    out.machinery = { brand: str(m.brand, 40), model: str(m.model, 40), year: num(m.year), condition, engineHours: num(m.engineHours), withDriver: bool(m.withDriver) };
  } else if (category === "market") {
    const m = obj(i.market);
    const kind = m.kind === "animal" ? "animal" : "product";
    out.market =
      kind === "product"
        ? { kind, productName: str(m.productName, 60), wholesale: bool(m.wholesale), minOrder: str(m.minOrder, 30), delivery: bool(m.delivery) }
        : { kind, breed: str(m.breed, 40), ageMonths: num(m.ageMonths), sex: m.sex === "male" || m.sex === "female" ? m.sex : undefined, weightKg: num(m.weightKg), vaccinated: bool(m.vaccinated) };
  } else {
    out.service = { ownEquipment: !!obj(i.service).ownEquipment };
  }
  return out;
}

/** Creates the listing (status "pending" until moderation). Photos are uploaded afterwards with its id. */
export async function createListing(input: unknown): Promise<{ ok: true; id: string } | { ok: false; code: string }> {
  if (!(await getSession())) return { ok: false, code: "auth_required" };
  const payload = sanitize(input);
  if (!payload) return { ok: false, code: "validation_failed" };
  try {
    const created = await serverApi<{ id: string; status: string }>("/listings", { method: "POST", body: JSON.stringify(payload) });
    return { ok: true, id: created.id };
  } catch (e) {
    return failure(e);
  }
}

export interface ListingPhoto {
  id: string;
  /** 400 px version. */
  url: string;
}
type ApiPhoto = { id: string; urls: Record<string, string> };
/** All photos of the listing after the change. */
type PhotosResult = { ok: true; photos: ListingPhoto[] } | { ok: false; code: string };
const toPhoto = (p: ApiPhoto): ListingPhoto => ({ id: p.id, url: p.urls["400"] });

/**
 * Uploads one already-downscaled photo. Called once per photo so each request stays under the
 * Server Action body limit (1 MB by default) and photos keep the order the seller chose.
 */
export async function uploadListingPhoto(listingId: string, form: FormData): Promise<PhotosResult> {
  if (!UUID.test(listingId)) return { ok: false, code: "listing_not_found" };
  if (!(await getSession())) return { ok: false, code: "auth_required" };
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, code: "no_files" };
  if (!IMAGE_TYPES.has(file.type)) return { ok: false, code: "unsupported_media_type" };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, code: "file_too_large" };
  const body = new FormData();
  body.append("photos", file, "photo.jpg");
  try {
    const photos = await serverApi<ApiPhoto[]>(`/media/listings/${listingId}/photos`, { method: "POST", body });
    return { ok: true, photos: photos.map(toPhoto) };
  } catch (e) {
    return failure(e);
  }
}

export async function removeListingPhoto(listingId: string, photoId: string): Promise<PhotosResult> {
  if (!UUID.test(listingId) || !UUID.test(photoId)) return { ok: false, code: "listing_not_found" };
  if (!(await getSession())) return { ok: false, code: "auth_required" };
  try {
    const photos = await serverApi<ApiPhoto[]>(`/media/listings/${listingId}/photos/${photoId}`, { method: "DELETE" });
    return { ok: true, photos: photos.map(toPhoto) };
  } catch (e) {
    return failure(e);
  }
}
