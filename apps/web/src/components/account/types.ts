import type { ListingStatus } from "./StatusBadge";

export interface MeDto {
  id: string;
  /** Null for accounts that signed up with Google. */
  phoneDisplay: string | null;
  /** Google email, shown only to the account owner. */
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  lang: "az" | "ru";
  role: "user" | "moderator" | "admin";
  fontScale: number;
  verifiedLevel: number;
  createdAt: string;
  counts: { activeListings: number; totalViews: number };
}

export interface MyListingDto {
  id: string;
  category: "land" | "machinery" | "market" | "service";
  dealType: "sale" | "rent";
  title: string;
  status: ListingStatus;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  unit: string | null;
  quantity: string | null;
  village: string | null;
  /** 400 px card photo; null when the listing has none. */
  photoUrl: string | null;
  viewsCount: number;
  vipUntil: string | null;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface VerificationDto {
  verifiedLevel: number;
  latest: { id: string; status: "pending" | "approved" | "rejected"; reason: string | null; createdAt: string; decidedAt: string | null } | null;
  eligibility: { phoneVerified: boolean; accountAgeOk: boolean; noUpheldReports: boolean };
}

/** Subset of GET /listings/:id/full used by the owner pages. */
export interface ListingFullDto {
  listing: {
    id: string;
    category: MyListingDto["category"];
    dealType: "sale" | "rent";
    title: string;
    description: string;
    status: ListingStatus;
    priceTotalQ: number | null;
    priceUnitQ: number | null;
    unit: string | null;
    quantity: string | null;
    viewsCount: number;
    isVip: boolean;
  };
  isOwner: boolean;
  photos: { id: string; urls: Record<string, string> }[];
  seller: { hasPhone: boolean };
}
