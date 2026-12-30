import { describe, expect, it, vi } from "vitest";
import { loadUsers, moreHref, parseUsersView, roleChoices, usersHref, type AdminUser, type UsersPage } from "./users";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i) }) as AdminUser);

describe("parseUsersView", () => {
  it("reads the filters and ignores unknown values", () => {
    expect(parseUsersView({ q: "  Əli ", role: "admin", status: "blocked", cursor: "abc", page: "3" })).toEqual({
      q: "Əli", role: "admin", status: "blocked", cursor: "abc", page: 3,
    });
    expect(parseUsersView({ q: ["a", "b"], role: "owner", status: "", cursor: "x".repeat(201), page: "-2" })).toEqual({
      q: "", role: "", status: "", cursor: undefined, page: 1,
    });
    expect(parseUsersView({ page: "999" }).page).toBe(10);
  });

  it("reads back the addresses it builds", () => {
    const view = parseUsersView({ q: "a&b@example.test", role: "moderator", page: "2" });
    const url = new URL(usersHref(view, view), "https://example.test");
    expect(parseUsersView(Object.fromEntries(url.searchParams))).toEqual(view);
    expect(usersHref({ q: "", role: "", status: "" })).toBe("/admin/istifadeciler");
  });
});

describe("moreHref", () => {
  it("adds a page, and starts a new screen from the cursor after ten", () => {
    expect(moreHref(parseUsersView({ q: "a", cursor: "c1" }), "c2")).toBe("/admin/istifadeciler?q=a&cursor=c1&page=2");
    expect(moreHref(parseUsersView({ q: "a", cursor: "c1", page: "10" }), "c2")).toBe("/admin/istifadeciler?q=a&cursor=c2");
  });
});

describe("loadUsers", () => {
  it("follows the cursor until every opened page is there", async () => {
    const get = vi.fn<(path: string) => Promise<UsersPage>>()
      .mockResolvedValueOnce({ items: rows(50), nextCursor: "c/1" })
      .mockResolvedValueOnce({ items: rows(10), nextCursor: "c2" });
    const res = await loadUsers(parseUsersView({ role: "user", page: "3" }), get);
    expect(get.mock.calls.map(([p]) => p)).toEqual(["/admin/users?role=user&limit=50", "/admin/users?role=user&limit=10&cursor=c%2F1"]);
    expect(res.items).toHaveLength(60);
    expect(res.nextCursor).toBe("c2");
  });

  it("stops at the end of the list", async () => {
    const get = vi.fn(async () => ({ items: rows(3), nextCursor: null }));
    expect((await loadUsers(parseUsersView({ page: "5" }), get)).items).toHaveLength(3);
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe("roleChoices", () => {
  it("offers the other roles, and only a demotion for blocked accounts", () => {
    expect(roleChoices({ role: "moderator", blockedAt: null })).toEqual(["user", "admin"]);
    expect(roleChoices({ role: "moderator", blockedAt: "2026-01-01" })).toEqual(["user"]);
    expect(roleChoices({ role: "user", blockedAt: "2026-01-01" })).toEqual([]);
  });
});
