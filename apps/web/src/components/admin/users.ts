export type Role = "user" | "moderator" | "admin";
export const ROLES: readonly Role[] = ["user", "moderator", "admin"];
export type UserStatus = "active" | "blocked";
const STATUSES: readonly UserStatus[] = ["active", "blocked"];

export interface AdminUser {
  id: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  role: Role;
  verifiedLevel: number;
  blockedAt: string | null;
  createdAt: string;
  activeListings: number;
  openReports: number;
}

export interface UsersPage {
  items: AdminUser[];
  nextCursor: string | null;
}

export interface UserFilters {
  q: string;
  role: Role | "";
  status: UserStatus | "";
}

export interface UsersView extends UserFilters {
  /** Start of the list; empty for the newest users. */
  cursor?: string;
  /** How many times "load more" was used from that start, plus one. */
  page: number;
}

export const USERS_PATH = "/admin/istifadeciler";
export const QUERY_MAX = 320;
const PAGE_SIZE = 20;
/** The most the API returns in one answer. */
const API_LIMIT = 50;
/** After this many pages on one screen "load more" starts a new screen, so one address never costs many API calls. */
export const MAX_PAGES = 10;

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

export function parseUsersView(sp: Record<string, string | string[] | undefined>): UsersView {
  const role = one(sp.role);
  const status = one(sp.status);
  const cursor = one(sp.cursor);
  const page = Number(one(sp.page));
  return {
    q: one(sp.q).slice(0, QUERY_MAX).trim(),
    role: ROLES.find((r) => r === role) ?? "",
    status: STATUSES.find((st) => st === status) ?? "",
    cursor: cursor && cursor.length <= 200 ? cursor : undefined,
    page: Number.isInteger(page) && page > 1 ? Math.min(page, MAX_PAGES) : 1,
  };
}

function filterParams({ q, role, status }: UserFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (role) p.set("role", role);
  if (status) p.set("status", status);
  return p;
}

export function usersHref(filters: UserFilters, { cursor, page = 1 }: { cursor?: string; page?: number } = {}): string {
  const p = filterParams(filters);
  if (cursor) p.set("cursor", cursor);
  if (page > 1) p.set("page", String(page));
  const s = p.toString();
  return s ? `${USERS_PATH}?${s}` : USERS_PATH;
}

export function moreHref(view: UsersView, nextCursor: string): string {
  return view.page < MAX_PAGES ? usersHref(view, { cursor: view.cursor, page: view.page + 1 }) : usersHref(view, { cursor: nextCursor });
}

/** Everything on screen for one address: the pages opened so far, read again so a changed user shows its new state. */
export async function loadUsers(view: UsersView, get: (path: string) => Promise<UsersPage>): Promise<UsersPage> {
  const wanted = view.page * PAGE_SIZE;
  const items: AdminUser[] = [];
  let cursor = view.cursor ?? null;
  do {
    const p = filterParams(view);
    p.set("limit", String(Math.min(API_LIMIT, wanted - items.length)));
    if (cursor) p.set("cursor", cursor);
    const res = await get(`/admin/users?${p}`);
    items.push(...res.items);
    cursor = res.nextCursor;
  } while (cursor && items.length < wanted);
  return { items, nextCursor: cursor };
}

/** Roles an account can be moved to. A blocked account cannot be promoted, only made an ordinary user. */
export function roleChoices(user: Pick<AdminUser, "role" | "blockedAt">): Role[] {
  return ROLES.filter((r) => r !== user.role && (!user.blockedAt || r === "user"));
}
