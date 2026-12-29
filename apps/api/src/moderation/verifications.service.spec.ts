import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../testing/fake-db.js';
import { VerificationsService } from './verifications.service.js';

const HOUR = 3_600_000;
const key = (name: string) => `private/verification/u1/${name}.webp`;
const stored = (k: string, ageHours: number) => ({ key: k, lastModified: new Date(Date.now() - ageHours * HOUR) });

const make = (pages: unknown[][], results: unknown[], deleteManyStrict = vi.fn((_keys: string[]) => Promise.resolve())) => {
  const fake = fakeDb(results);
  const listPages = vi.fn(async function* () { yield* pages; });
  const svc = new VerificationsService(fake.db, { listPages, deleteManyStrict } as never, {} as never);
  return { fake, listPages, deleteManyStrict, svc };
};

describe('VerificationsService.purgeOldImages', () => {
  it('deletes only day-old photos that no entitled request uses', async () => {
    const { fake, listPages, deleteManyStrict, svc } = make(
      [[
        stored(key('pending-front'), 900), stored(key('pending-selfie'), 900), stored(key('orphan'), 25), stored(key('fresh'), 23),
        { key: key('undated'), lastModified: null }, stored('avatars/u1/a.webp', 900),
      ]],
      [[{ frontKey: key('pending-front'), selfieKey: key('pending-selfie') }]],
    );
    await svc.purgeOldImages();
    expect(listPages).toHaveBeenCalledWith('private/verification/');
    expect(deleteManyStrict.mock.calls).toEqual([[[key('orphan')]]]);

    // Pending requests, and decided ones inside the retention period, keep their photos.
    const { sql, params } = new PgDialect().sqlToQuery(fake.arg(0, 'where') as SQL);
    expect(sql).toMatch(/"status" = \$\d+ or "verification_requests"."decided_at" is null or "verification_requests"."decided_at" > \$\d+/);
    expect(params).toContain('pending');
    const cutoff = new Date(params.at(-1) as string).getTime();
    expect(Math.abs(Date.now() - 30 * 24 * HOUR - cutoff)).toBeLessThan(60_000);
  });

  it('asks the database nothing when every photo is fresh', async () => {
    const { fake, deleteManyStrict, svc } = make([[stored(key('a'), 1)]], []);
    await svc.purgeOldImages();
    expect(fake.executed()).toBe(0);
    expect(deleteManyStrict).not.toHaveBeenCalled();
  });

  it('carries on with the next page when one fails, and never throws', async () => {
    const failing = vi.fn((_keys: string[]) => Promise.resolve()).mockRejectedValueOnce(new Error('storage down'));
    const { deleteManyStrict, svc } = make([[stored(key('a'), 48)], [stored(key('b'), 48)]], [[], []], failing);
    await svc.purgeOldImages();
    expect(deleteManyStrict.mock.calls).toEqual([[[key('a')]], [[key('b')]]]);
  });
});
