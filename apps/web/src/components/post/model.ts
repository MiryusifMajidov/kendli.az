import { derivePrice, UNITS } from "@sifte/shared";
import type { PostStrings } from "@/i18n/post";
import { parseManatToQ } from "../../lib/money";
import { approxAreaSqM, checkOutline, cleanOutline, sotFromSqM, type BoundaryReason } from "../map/geometry";

export type Category = "land" | "machinery" | "market" | "service";
export type Lang = "az" | "ru";
export type PriceMode = "total" | "unit";
export type LandUnit = (typeof UNITS.land)[number];
export type ProductUnit = (typeof UNITS.product)[number];
export type RentUnit = (typeof UNITS.machineryRent)[number];
export type ServiceUnit = (typeof UNITS.service)[number];

export interface ListingType {
  id: number;
  category: Category;
  slug: string;
  nameAz: string;
  nameRu: string;
  isOther: boolean;
}

export interface District {
  id: number;
  name: string;
  kind: "city" | "rayon";
  /** Only if the API ever sends it; districtCenters.ts has the seed values. */
  center?: LatLng | null;
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** Body of POST /listings (see apps/api/src/listings/listings.dto.ts). */
export interface CreateListingPayload {
  /** One id per draft: a repeated send returns the listing already created. */
  clientId?: string;
  category: Category;
  dealType: "sale" | "rent";
  title: string;
  description: string;
  typeId?: number;
  otherText?: string;
  priceMode: PriceMode | "negotiable";
  /** Left out, like quantity, when the price is negotiable. */
  amountQ?: number;
  quantity?: number;
  unit: string;
  districtId?: number;
  village?: string;
  location?: LatLng;
  land?: { hasWater: boolean; hasDocument: boolean; nearRoad: boolean; hasPower: boolean };
  machinery?: { brand?: string; model?: string; year?: number; condition?: "new" | "used" | "repair"; engineHours?: number; withDriver?: boolean };
  market?: {
    kind: "product" | "animal";
    productName?: string;
    wholesale?: boolean;
    minOrder?: string;
    delivery?: boolean;
    breed?: string;
    ageMonths?: number;
    sex?: "male" | "female";
    weightKg?: number;
    vaccinated?: boolean;
  };
  service?: { ownEquipment: boolean };
}

export interface PhotoItem {
  key: string;
  name: string;
  /** Downscaled JPEG ready for upload; null while it is being prepared. */
  file: File | null;
  url: string | null;
}

export type LandFeature = "hasWater" | "hasDocument" | "nearRoad" | "hasPower";
export const LAND_FEATURES: LandFeature[] = ["hasWater", "hasDocument", "nearRoad", "hasPower"];

/** Everything the wizard collects. Numbers stay as typed strings until the payload is built. */
export interface Draft {
  category: Category | null;
  dealType: "sale" | "rent";
  photos: PhotoItem[];
  typeId: number | null;
  otherText: string;
  title: string;
  description: string;
  amount: string;
  priceMode: PriceMode;
  // land
  area: string;
  landUnit: LandUnit;
  features: Record<LandFeature, boolean>;
  // market
  marketKind: "product" | "animal";
  productName: string;
  productQty: string;
  productUnit: ProductUnit;
  wholesale: boolean;
  minOrder: string;
  delivery: boolean;
  breed: string;
  ageMonths: string;
  sex: "" | "male" | "female";
  weightKg: string;
  vaccinated: boolean;
  headCount: string;
  // machinery
  brand: string;
  model: string;
  year: string;
  condition: "" | "new" | "used" | "repair";
  engineHours: string;
  rentUnit: RentUnit;
  withDriver: boolean;
  // service
  serviceUnit: ServiceUnit;
  negotiable: boolean;
  ownEquipment: boolean;
  // location
  districtId: number | null;
  village: string;
  location: LatLng | null;
  /** Land only: plot corners drawn on the map, in order (open ring). Empty when not drawn. */
  boundary: LatLng[];
}

export const EMPTY_DRAFT: Draft = {
  category: null,
  dealType: "sale",
  photos: [],
  typeId: null,
  otherText: "",
  title: "",
  description: "",
  amount: "",
  priceMode: "total",
  area: "",
  landUnit: "sot",
  features: { hasWater: false, hasDocument: false, nearRoad: false, hasPower: false },
  marketKind: "product",
  productName: "",
  productQty: "",
  productUnit: "kq",
  wholesale: false,
  minOrder: "",
  delivery: false,
  breed: "",
  ageMonths: "",
  sex: "",
  weightKg: "",
  vaccinated: false,
  headCount: "1",
  brand: "",
  model: "",
  year: "",
  condition: "",
  engineHours: "",
  rentUnit: "gun",
  withDriver: false,
  serviceUnit: "sot",
  negotiable: false,
  ownEquipment: false,
  districtId: null,
  village: "",
  location: null,
  boundary: [],
};

export const MAX_PHOTOS = 10;
export const TITLE_MAX = 60;
export const DESC_MAX = 1000;
export const OTHER_MAX = 40;
/** Same box the API accepts for `location`. */
export const AZ_BOX = { minLat: 38, maxLat: 42, minLng: 44, maxLng: 51 };

/** Fills `{name}` placeholders in a dictionary string. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** "1 250,5" / "1250.5" → 1250.5; empty or malformed → NaN. */
export function parseNum(raw: string): number {
  const s = raw.replace(/[\s ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

function parseInt0(raw: string): number {
  const s = raw.replace(/[\s ]/g, "");
  return /^\d+$/.test(s) ? Number(s) : NaN;
}

const hasMax3Decimals = (q: number) => Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-6;

/** "Razılaşma ilə": only services may go without an amount. */
export function isNegotiable(d: Draft): boolean {
  return d.category === "service" && d.negotiable;
}

/** Quantity, unit and price mode as the API expects them for the chosen category. */
export function priceShape(d: Draft): { quantity: number; unit: string; priceMode: PriceMode } {
  switch (d.category) {
    case "land":
      return { quantity: parseNum(d.area), unit: d.landUnit, priceMode: d.priceMode };
    case "market":
      return d.marketKind === "animal"
        ? { quantity: parseInt0(d.headCount), unit: "bas", priceMode: d.priceMode }
        : { quantity: parseNum(d.productQty), unit: d.productUnit, priceMode: d.priceMode };
    case "machinery":
      return d.dealType === "rent" ? { quantity: 1, unit: d.rentUnit, priceMode: "unit" } : { quantity: 1, unit: "eded", priceMode: "total" };
    case "service":
      return { quantity: 1, unit: d.serviceUnit, priceMode: "unit" };
    default:
      return { quantity: NaN, unit: "", priceMode: "total" };
  }
}

/** Live preview price: total and per-unit in qəpik, or null while the numbers are incomplete or the price is negotiable. */
export function livePrice(d: Draft) {
  if (isNegotiable(d)) return null;
  const { quantity, priceMode } = priceShape(d);
  return derivePrice({ mode: priceMode, amountQ: parseManatToQ(d.amount), quantity });
}

export type Errors = Partial<Record<string, string>>;

export function typesFor(types: ListingType[], d: Draft): ListingType[] {
  if (!d.category) return [];
  const list = types.filter((t) => t.category === d.category);
  if (d.category === "market") return list.filter((t) => t.slug.startsWith("animal-"));
  return list;
}

/** Whether the category form asks for a type chip. Market products have no type. */
export function needsType(d: Draft): boolean {
  return d.category !== null && !(d.category === "market" && d.marketKind === "product");
}

export function validateStep(step: number, d: Draft, s: PostStrings, types: ListingType[]): Errors {
  const e: Errors = {};
  if (step === 1) {
    if (!d.category) e.category = s.errCategory;
    return e;
  }
  if (step === 2) {
    if (d.photos.length > MAX_PHOTOS) e.photos = s.photoLimit;
    else if (d.photos.some((p) => !p.file)) e.photos = s.photoWait;
    return e;
  }
  if (step === 3) {
    if (needsType(d)) {
      const chosen = typesFor(types, d).find((t) => t.id === d.typeId);
      if (!chosen) e.typeId = s.errType;
      else if (chosen.isOther) {
        const len = d.otherText.trim().length;
        if (len < 2 || len > OTHER_MAX) e.otherText = s.errOtherText;
      }
    }
    const title = d.title.trim();
    if (title.length < 3 || title.length > TITLE_MAX) e.title = s.errTitle;
    if (d.description.trim().length > DESC_MAX) e.description = s.errDescription;

    if (d.category === "land") {
      const q = parseNum(d.area);
      if (!(q > 0) || q > 1e9 || !hasMax3Decimals(q)) e.area = s.errQuantity;
    }
    if (d.category === "market") {
      if (d.marketKind === "product") {
        if (!d.productName.trim() || d.productName.trim().length > 60) e.productName = s.errProductName;
        const q = parseNum(d.productQty);
        if (!(q > 0) || q > 1e9 || !hasMax3Decimals(q)) e.productQty = s.errQuantity;
        if (d.minOrder.trim().length > 30) e.minOrder = s.errMinOrder;
      } else {
        const heads = parseInt0(d.headCount);
        if (!(heads > 0) || heads > 1e6) e.headCount = s.errHeadCount;
        if (d.ageMonths.trim() && !(parseInt0(d.ageMonths) >= 0 && parseInt0(d.ageMonths) <= 600)) e.ageMonths = s.errAge;
        if (d.weightKg.trim() && !(parseInt0(d.weightKg) > 0 && parseInt0(d.weightKg) <= 5000)) e.weightKg = s.errWeight;
      }
    }
    if (d.category === "machinery") {
      if (d.year.trim()) {
        const y = parseInt0(d.year);
        if (!(y >= 1950 && y <= new Date().getFullYear() + 1)) e.year = s.errYear;
      }
      if (d.engineHours.trim() && !(parseInt0(d.engineHours) >= 0)) e.engineHours = s.errEngineHours;
    }

    if (isNegotiable(d)) return e;
    const amountQ = parseManatToQ(d.amount);
    if (!(amountQ > 0) || amountQ > 10_000_000_000) e.amount = s.errAmount;
    else if (!e.area && !e.productQty && !e.headCount) {
      const p = livePrice(d);
      if (!p || p.totalQ > 10_000_000_000) e.amount = s.errPriceCalc;
    }
    return e;
  }
  if (step === 4) {
    if (!d.districtId) e.districtId = s.errDistrict;
    if (d.village.trim().length > 80) e.village = s.errVillage;
    if (d.location && !inAz(d.location)) e.location = s.locationOutside;
    if (d.category === "land" && d.boundary.length > 0) {
      const reason = checkOutline(d.boundary);
      if (reason) e.boundary = boundaryText(reason, s);
    }
  }
  return e;
}

export function inAz(p: LatLng): boolean {
  return p.lat >= AZ_BOX.minLat && p.lat <= AZ_BOX.maxLat && p.lng >= AZ_BOX.minLng && p.lng <= AZ_BOX.maxLng;
}

const opt = (v: string) => (v.trim() ? v.trim() : undefined);
const optInt = (v: string) => (v.trim() ? parseInt0(v) : undefined);

/** Builds the POST /listings body from a validated draft. */
export function buildPayload(d: Draft, types: ListingType[]): CreateListingPayload {
  const category = d.category!;
  const { quantity, unit, priceMode } = priceShape(d);
  const negotiable = isNegotiable(d);
  const type = needsType(d) ? typesFor(types, d).find((t) => t.id === d.typeId) : undefined;
  const base: CreateListingPayload = {
    category,
    dealType: category === "service" ? "sale" : d.dealType,
    title: d.title.trim(),
    description: d.description.trim(),
    typeId: type?.id,
    otherText: type?.isOther ? d.otherText.trim() : undefined,
    priceMode: negotiable ? "negotiable" : priceMode,
    amountQ: negotiable ? undefined : parseManatToQ(d.amount),
    quantity: negotiable ? undefined : quantity,
    unit,
    districtId: d.districtId ?? undefined,
    village: opt(d.village),
    location: d.location ?? undefined,
  };
  switch (category) {
    case "land":
      return { ...base, land: { ...d.features } };
    case "machinery":
      return {
        ...base,
        machinery: {
          brand: opt(d.brand),
          model: opt(d.model),
          year: optInt(d.year),
          condition: d.condition || undefined,
          engineHours: optInt(d.engineHours),
          withDriver: d.dealType === "rent" ? d.withDriver : undefined,
        },
      };
    case "market":
      return {
        ...base,
        market:
          d.marketKind === "product"
            ? { kind: "product", productName: opt(d.productName), wholesale: d.wholesale, minOrder: opt(d.minOrder), delivery: d.delivery }
            : { kind: "animal", breed: opt(d.breed), ageMonths: optInt(d.ageMonths), sex: d.sex || undefined, weightKg: optInt(d.weightKg), vaccinated: d.vaccinated },
      };
    case "service":
      return { ...base, service: { ownEquipment: d.ownEquipment } };
  }
}

/** Friendly text for an API error code. */
export function errorText(code: string, s: PostStrings): string {
  const key = `err_${code}` as keyof PostStrings;
  return (s[key] as string | undefined) ?? s.err_unknown;
}

export function unitName(unit: string, s: PostStrings): string {
  return (s[`unit_${unit}` as keyof PostStrings] as string | undefined) ?? unit;
}

/** Short unit name for use after a number: "7 дн.", "20 сот.". */
export function unitShort(unit: string, s: PostStrings): string {
  return (s[`unitShort_${unit}` as keyof PostStrings] as string | undefined) ?? unitName(unit, s);
}

export function unitPriceLabel(unit: string, s: PostStrings): string {
  return (s[`priceUnit_${unit}` as keyof PostStrings] as string | undefined) ?? s.amount;
}

export function typeName(t: ListingType, lang: Lang): string {
  return lang === "ru" ? t.nameRu : t.nameAz;
}

/** Friendly text for an invalid_boundary reason (client check or API answer). */
export function boundaryText(reason: string | undefined, s: PostStrings): string {
  const key = `boundary_${reason as BoundaryReason}` as keyof PostStrings;
  return (s[key] as string | undefined) ?? s.boundary_unknown;
}

/** Drawn plot area in sot, or null until there are 3 usable corners. */
export function drawnSot(points: LatLng[]): number | null {
  const pts = cleanOutline(points);
  return pts.length >= 3 ? sotFromSqM(approxAreaSqM(pts)) : null;
}

/** The area the seller typed in step 3, in sot (1 ha = 100 sot); null if not a valid number. */
export function typedSot(d: Draft): number | null {
  const q = parseNum(d.area);
  if (!(q > 0)) return null;
  return d.landUnit === "ha" ? q * 100 : q;
}

/** True when the drawn and typed areas differ by more than 25% (of the typed area). */
export function areaMismatch(drawn: number | null, typed: number | null): boolean {
  if (drawn == null || typed == null || drawn <= 0) return false;
  return Math.abs(drawn - typed) / typed > 0.25;
}
