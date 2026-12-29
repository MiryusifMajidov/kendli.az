import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../testing/fake-db.js';
import { REPORTS_PER_HOUR } from './moderation.constants.js';
import { ReportsService } from './reports.service.js';

const input = { targetType: 'listing', targetId: 'l1', reason: 'fraud' } as const;

const make = (results: unknown[], hits = 1) => {
  const fake = fakeDb(results);
  const incr = vi.fn();
  const multi = { incr: (key: string) => (incr(key), multi), expire: () => multi, exec: async () => [[null, hits], [null, 1]] };
  return { fake, incr, svc: new ReportsService(fake.db, { multi: () => multi } as never) };
};
/** Owner, row lock, insert, then the number of reporters who count. */
const reported = (reporters: number) => [[{ ownerId: 'u2' }], [], [{ id: 'r1' }], [{ reporters }], [{ id: 'l1' }], []];

describe('ReportsService.create', () => {
  it('hides the listing once enough established accounts have reported it', async () => {
    const { fake, svc } = make(reported(3));
    await expect(svc.create('u1', input)).resolves.toEqual({ id: 'r1', hidden: true });
    expect(fake.arg(4, 'set')).toMatchObject({ status: 'pending' });
    const { sql, params } = new PgDialect().sqlToQuery(fake.arg(3, 'where') as SQL);
    expect(sql).toContain('"users"."created_at" <=');
    expect(sql).toContain('"users"."blocked_at" is null');
    expect(sql).toContain('"users"."deleted_at" is null');
    const cutoff = Date.now() - new Date(params.at(-1) as string).getTime();
    expect(Math.round(cutoff / 3_600_000)).toBe(72);
  });

  it('keeps the report but leaves the listing live below the threshold', async () => {
    const { fake, svc } = make(reported(2));
    await expect(svc.create('u1', input)).resolves.toEqual({ id: 'r1', hidden: false });
    expect(fake.calls.some((c) => c.method === 'update')).toBe(false);
  });

  it('limits how many reports one user sends', async () => {
    const { fake, incr, svc } = make(reported(3), REPORTS_PER_HOUR + 1);
    await expect(svc.create('u1', input)).rejects.toMatchObject({ status: 429, response: { code: 'report_rate_limited' } });
    expect(incr).toHaveBeenCalledWith('rl:report:u1');
    expect(fake.calls.some((c) => c.method === 'insert')).toBe(false);
  });
});
