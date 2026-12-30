import { Logger } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../common/roles.guard.js';
import { users } from '../database/schema/index.js';
import { fakeDb } from '../testing/fake-db.js';
import { AdminController } from './admin.controller.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminUsersQuery } from './moderation.dto.js';
import { decodeCursor, encodeCursor } from './moderation.rules.js';

const ID = '7f0c3f52-6a53-4c5e-9f0e-0d6a5a3f1b11';
const make = (results: unknown[]) => {
  const fake = fakeDb(results);
  return { fake, svc: new AdminUsersService(fake.db) };
};
const row = (id: string, role: string, blockedAt: Date | null = null) => ({ id, role, blockedAt });
const render = (q: SQL) => new PgDialect().sqlToQuery(q);

afterEach(() => vi.restoreAllMocks());

describe('AdminUsersService.stats', () => {
  it('returns the counts grouped by area and skips deleted users', async () => {
    const userCounts = { total: 5, new7d: 2, blocked: 1 };
    const listingCounts = { active: 3, pending: 1, new7d: 4 };
    const { fake, svc } = make([[userCounts], [listingCounts], [{ open: 6 }], [{ pending: 7 }], [{ last7d: 8 }]]);
    await expect(svc.stats()).resolves.toEqual({
      users: userCounts, listings: listingCounts, reports: { open: 6 }, verifications: { pending: 7 }, messages: { last7d: 8 },
    });
    expect(render(fake.arg(0, 'where') as SQL).sql).toBe('"users"."deleted_at" is null');
  });
});

describe('AdminUsersService.list', () => {
  const list = async (query: Record<string, unknown>, rows: unknown[] = []) => {
    const { fake, svc } = make([rows]);
    const res = await svc.list(AdminUsersQuery.parse(query));
    return { fake, res, where: render(fake.arg(0, 'where') as SQL) };
  };

  it('always excludes deleted users and combines the filters', async () => {
    expect((await list({})).where.sql).toBe('"users"."deleted_at" is null');
    const { where } = await list({ role: 'moderator', status: 'blocked' });
    expect(where).toMatchObject({
      sql: '("users"."deleted_at" is null and "users"."role" = $1 and "users"."blocked_at" is not null)', params: ['moderator'],
    });
  });

  it('searches the name and e-mail literally, and the id only when q is one', async () => {
    const text = (await list({ q: ' A%_b ' })).where;
    expect(text.params).toEqual(['A%_b', 'a%_b']);
    expect(text.sql).not.toContain('like');
    // A lone ь folds to '', which strpos finds in every name.
    expect(text.sql).toContain("nullif(public.az_search($1), '')");
    expect(text.sql).not.toContain('"users"."id" = $');
    const byId = (await list({ q: ID })).where;
    expect(byId.sql).toContain('"users"."id" = $3');
    expect(byId.params[2]).toBe(ID);
  });

  it('compares subqueries with the outer user row', async () => {
    const { fake } = await list({});
    const { sql } = drizzle.mock().select(fake.arg(0, 'select') as never).from(users).toSQL();
    for (const column of ['"user_identities"."user_id"', '"listings"."user_id"', '"reports"."target_user_id"']) {
      expect(sql).toContain(`${column} = "users"."id"`);
    }
  });

  it('pages with a cursor of the last returned row', async () => {
    const t = '2026-01-02T03:04:05.123456Z';
    const rows = [{ id: ID, cursorTs: t }, { id: 'next', cursorTs: t }];
    const { res, fake } = await list({ limit: '1' }, rows);
    expect(fake.arg(0, 'limit')).toBe(2);
    expect(res.items).toEqual([{ id: ID }]);
    expect(decodeCursor(res.nextCursor!)).toEqual({ t, id: ID });
    expect((await list({ limit: '2' }, rows)).res.nextCursor).toBeNull();
    expect((await list({ cursor: encodeCursor({ t, id: ID }) })).where.params).toEqual([t, ID]);
    await expect(list({ cursor: 'x' })).rejects.toMatchObject({ response: { code: 'cursor_invalid' } });
  });

  it('caps the page size', () => {
    expect(AdminUsersQuery.parse({}).limit).toBe(20);
    expect(AdminUsersQuery.safeParse({ limit: '51' }).success).toBe(false);
  });
});

describe('AdminUsersService.setRole', () => {
  it('locks both rows in id order, changes the role and logs ids only', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const { fake, svc } = make([[row('a1', 'admin'), row('u1', 'user')], []]);
    await expect(svc.setRole('u1', 'a1', 'moderator')).resolves.toEqual({ id: 'u1', role: 'moderator' });
    expect(fake.arg(0, 'for')).toBe('update');
    expect(render(fake.arg(0, 'orderBy') as SQL).sql).toBe('"users"."id" asc');
    expect(fake.arg(1, 'set')).toEqual({ role: 'moderator' });
    expect(log).toHaveBeenCalledExactlyOnceWith('action=set_role actor=a1 target=u1 from=user to=moderator');
  });

  it.each([
    ['your own role', 'a1', [], 409, 'cannot_change_own_role'],
    ['an unknown or deleted user', 'u1', [row('a1', 'admin')], 404, 'user_not_found'],
    ['promoting a blocked user', 'u1', [row('a1', 'admin'), row('u1', 'user', new Date())], 409, 'user_is_blocked'],
    ['a caller demoted while waiting for the lock', 'u1', [row('a1', 'user'), row('u1', 'admin')], 403, 'forbidden'],
    ['a caller blocked meanwhile', 'u1', [row('a1', 'admin', new Date()), row('u1', 'user')], 403, 'forbidden'],
  ])('refuses %s', async (_, target, rows, status, code) => {
    const { fake, svc } = make([rows]);
    await expect(svc.setRole(target, 'a1', 'moderator')).rejects.toMatchObject({ status, response: { code } });
    expect(fake.calls.some((c) => c.method === 'update')).toBe(false);
  });

  it('allows demoting a blocked moderator', async () => {
    const { svc } = make([[row('a1', 'admin'), row('u1', 'moderator', new Date())], []]);
    await expect(svc.setRole('u1', 'a1', 'user')).resolves.toEqual({ id: 'u1', role: 'user' });
  });
});

describe('AdminController roles', () => {
  it('opens user management to admins only and statistics to moderators too', () => {
    const roles = (method: keyof AdminController) => Reflect.getMetadata(ROLES_KEY, AdminController.prototype[method]) as unknown;
    for (const method of ['listUsers', 'setUserRole', 'block', 'unblock'] as const) expect(roles(method)).toEqual(['admin']);
    expect(roles('stats')).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, AdminController)).toEqual(['moderator', 'admin']);
  });
});
