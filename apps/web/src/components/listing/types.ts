/** Response shapes of the API endpoints used by the feed and the listing page. */

export type Category = "land" | "machinery" | "market" | "service";
export type Lang = "az" | "ru";

export interface PhotoUrls {
  1600: string;
  960: string;
  400: string;
}

/** GET /search/listings item. */
export interface SearchItem {
  id: string;
  category: Category;
  dealType: "sale" | "rent";
  typeId: number | null;
  title: string;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  unit: string | null;
  quantity: string | null;
  districtId: number | null;
  village: string | null;
  viewsCount: number;
  bumpedAt: string;
  isVip: boolean;
  photoUrl: string | null;
}

export interface SearchPage {
  items: SearchItem[];
  total: number;
  page: number;
  limit: number;
}

/** GET /listings/:id/full. */
export interface ListingFull {
  listing: {
    id: string;
    category: Category;
    typeId: number | null;
    dealType: "sale" | "rent";
    title: string;
    description: string;
    lang: string;
    priceTotalQ: number | null;
    priceUnitQ: number | null;
    unit: string | null;
    quantity: string | null;
    districtId: number | null;
    village: string | null;
    status: "pending" | "active" | "rejected" | "sold" | "archived";
    vipUntil: string | null;
    bumpedAt: string;
    viewsCount: number;
    createdAt: string;
    updatedAt: string;
    isVip: boolean;
  };
  isOwner: boolean;
  details: Record<string, unknown> | null;
  photos: { id: string; width: number | null; height: number | null; urls: PhotoUrls }[];
  type: { nameAz: string; nameRu: string; isOther: boolean } | null;
  otherText: string | null;
  seller: { id: string; name: string | null; avatarUrl: string | null; verifiedLevel: number; memberSince: string; hasPhone: boolean };
  location: { lat: number; lng: number } | null;
}

/** GET /listings/:id/engagement. */
export interface Engagement {
  likes: number;
  saves: number;
  comments: number;
  viewsCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
}

export interface CommentItem {
  id: string;
  body: string;
  lang: string;
  parentId: string | null;
  createdAt: string;
  author: { id: string | null; name: string | null; avatarUrl: string | null; verifiedLevel: number; isSeller: boolean; deleted: boolean };
}

export interface CommentPage {
  items: CommentItem[];
  nextCursor: string | null;
}

export interface District {
  id: number;
  name: string;
  kind: "city" | "rayon";
}

/** Result of a server action: data on success, an API error code otherwise. */
export type Result<T = object> = ({ ok: true } & T) | { ok: false; code: string };

export const REPORT_REASONS = ["fraud", "fake", "sold", "wrong_price", "wrong_category", "offensive", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
