/** Server components call the API over the internal network; the browser goes through Caddy at /api. */
const BASE =
  typeof window === "undefined"
    ? process.env.INTERNAL_API_URL ?? "http://localhost:3000/api"
    : process.env.NEXT_PUBLIC_API_URL ?? "/api";

export type Category = "land" | "machinery" | "market" | "service";

export interface ListingCardDto {
  id: string;
  category: Category;
  dealType: "sale" | "rent";
  title: string;
  priceTotalQ: number | null;
  priceUnitQ: number | null;
  unit: string | null;
  quantity: string | null;
  village: string | null;
  viewsCount: number;
  isVip: boolean;
}

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(`${status} ${code}`);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { ...init, headers: { "content-type": "application/json", ...init?.headers } });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { code?: string };
    throw new ApiError(res.status, body.code ?? "unknown");
  }
  return res.json() as Promise<T>;
}
