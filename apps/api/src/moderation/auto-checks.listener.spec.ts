import { describe, expect, it } from 'vitest';
import type { ModerationMode } from '../config/env.js';
import { fakeDb } from '../testing/fake-db.js';
import { AutoChecksListener } from './auto-checks.listener.js';

const scamListing = {
  userId: 'u1', category: 'market', dealType: 'sale', title: 'Qoyun satılır', description: 'Əvvəlcədən ödəniş kartla',
  otherText: null, unit: 'eded', quantity: '1', priceTotalQ: 30_000, priceUnitQ: 30_000,
};

const run = async (mode: ModerationMode, listing: Record<string, unknown> = scamListing) => {
  const fake = fakeDb([[listing], [{ recent: 1 }], [], []]);
  const flags = await new AutoChecksListener(fake.db, { get: () => mode } as never).check('l1');
  return { flags, fake };
};

describe('AutoChecksListener', () => {
  it("'post': records the flags but leaves the listing live", async () => {
    const { flags, fake } = await run('post');
    expect(flags.length).toBeGreaterThan(0);
    expect(fake.calls.some((c) => c.method === 'insert')).toBe(true);
    expect(fake.calls.some((c) => c.method === 'update')).toBe(false);
  });

  it("'pre': records the flags and holds the listing back as pending", async () => {
    const { flags, fake } = await run('pre');
    expect(flags.length).toBeGreaterThan(0);
    expect(fake.calls.find((c) => c.method === 'set')?.args[0]).toMatchObject({ status: 'pending' });
  });

  it("re-check after a text edit flags the new text without the daily-count query", async () => {
    const fake = fakeDb([[scamListing], [], []]);
    const flags = await new AutoChecksListener(fake.db, { get: () => 'post' } as never).check('l1', { rateLimit: false });
    expect(flags.length).toBeGreaterThan(0);
    expect(fake.calls.filter((c) => c.method === 'select')).toHaveLength(1);
    expect(fake.calls.some((c) => c.method === 'update')).toBe(false);
  });

  it('does nothing for a clean listing', async () => {
    const { flags, fake } = await run('pre', { ...scamListing, description: 'Sağlam, peyvəndli' });
    expect(flags).toEqual([]);
    expect(fake.calls.some((c) => c.method === 'insert' || c.method === 'update')).toBe(false);
  });
});
