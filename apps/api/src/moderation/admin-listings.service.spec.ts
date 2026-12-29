import { describe, expect, it, vi } from 'vitest';
import { getTableName, type SQL, type Table } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { Events } from '../common/events.js';
import type { ModerationMode } from '../config/env.js';
import { fakeDb, type RecordedCall } from '../testing/fake-db.js';
import { AdminListingsService } from './admin-listings.service.js';

const make = (results: unknown[], mode: ModerationMode = 'post') => {
  const fake = fakeDb(results);
  const emit = vi.fn();
  const svc = new AdminListingsService(fake.db, { emit } as never, { get: () => mode } as never);
  return { fake, emit, svc };
};

const seller = { id: 'u1', name: 'Əli', phone: '+994501234567', verifiedLevel: 0, blockedAt: null, createdAt: new Date() };
const item = (id: string, status: string) => ({
  id, status, category: 'land', typeId: 1, otherText: null, title: 'Torpaq', description: '', priceTotalQ: 100,
  priceUnitQ: 10, unit: 'sot', quantity: '10', districtId: 1, village: null, createdAt: new Date(),
  cursorTs: '2026-12-01T00:00:00.000000Z', seller,
});

/** Flattens the SQL chunks drizzle builds so a test can look for words in a WHERE clause. */
function sqlText(value: unknown, seen = new Set<unknown>()): string {
  if (value === null || typeof value !== 'object' || seen.has(value)) return typeof value === 'string' ? value : '';
  seen.add(value);
  const v = value as { queryChunks?: unknown[]; value?: unknown; name?: unknown };
  if (Array.isArray(v.queryChunks)) return v.queryChunks.map((c) => sqlText(c, seen)).join(' ');
  if (Array.isArray(v.value)) return v.value.join(' ');
  if (typeof v.value === 'string') return v.value;
  if (typeof v.name === 'string') return v.name;
  return '';
}
const whereOf = (calls: RecordedCall[]) => sqlText(calls.find((c) => c.method === 'where')?.args[0]);

describe('AdminListingsService rejection reason', () => {
  it('stores the reason on reject', async () => {
    const { fake, svc } = make([[{ userId: 'u1' }]]);
    await svc.reject('l1', { reason: 'Saxta elan' });
    expect(fake.arg(0, 'set')).toMatchObject({ status: 'rejected', rejectionReason: 'Saxta elan' });
  });

  it('hides a live or sold listing too and tells the owner', async () => {
    const { fake, emit, svc } = make([[{ userId: 'u1' }]]);
    await expect(svc.reject('l1', { reason: 'Qadağan olunmuş məhsul' })).resolves.toEqual({ id: 'l1', status: 'rejected' });
    expect(emit).toHaveBeenCalledWith(Events.ListingRejected, { listingId: 'l1', userId: 'u1', reason: 'Qadağan olunmuş məhsul' });
    const { params } = new PgDialect().sqlToQuery(fake.arg(0, 'where') as SQL);
    expect(params).toEqual(['l1', 'pending', 'active', 'sold']);
  });
});

describe('AdminListingsService.approve', () => {
  it('publishes a pending listing, clears its flags and announces it', async () => {
    const { fake, emit, svc } = make([[{ status: 'pending', userId: 'u1' }], [], [], []]);
    await expect(svc.approve('l1', 'm1')).resolves.toEqual({ id: 'l1', status: 'active' });
    expect(fake.arg(1, 'set')).toMatchObject({ status: 'active', rejectionReason: null });
    // The reports that hid it are answered, so one more report cannot hide it again.
    expect(getTableName(fake.arg(2, 'update') as Table)).toBe('reports');
    expect(fake.arg(2, 'set')).toMatchObject({ status: 'dismissed', decidedBy: 'm1', decidedAt: expect.any(Date) });
    expect(fake.callsOf(3)[0].method).toBe('delete');
    expect(emit).toHaveBeenCalledWith(Events.ListingApproved, { listingId: 'l1', userId: 'u1' });
  });

  it('OK on a live flagged listing only clears the flags, without a second "published" notice', async () => {
    const { fake, emit, svc } = make([[{ status: 'active', userId: 'u1' }], []]);
    await expect(svc.approve('l1', 'm1')).resolves.toEqual({ id: 'l1', status: 'active' });
    expect(fake.calls.some((c) => c.method === 'update')).toBe(false);
    expect(fake.callsOf(1)[0].method).toBe('delete');
    expect(emit).not.toHaveBeenCalled();
  });

  it('refuses listings that are already rejected, sold or archived', async () => {
    const { svc } = make([[{ status: 'rejected', userId: 'u1' }]]);
    await expect(svc.approve('l1', 'm1')).rejects.toMatchObject({ response: { code: 'listing_not_pending' } });
  });

  it('404s for an unknown listing', async () => {
    const { svc } = make([[]]);
    await expect(svc.approve('l1', 'm1')).rejects.toMatchObject({ response: { code: 'listing_not_found' } });
  });
});

describe('AdminListingsService queues', () => {
  it("'post' pending queue: report-hidden listings plus live ones with flags, flags attached", async () => {
    const { fake, svc } = make([[item('l1', 'active'), item('l2', 'pending')], [{ listingId: 'l1', code: 'price_land_too_low', detail: null }]]);
    const res = await svc.pending();
    const where = whereOf(fake.callsOf(0));
    expect(where).toContain('pending');
    expect(where).toContain('active');
    expect(where).toContain('exists');
    expect(res.items[0]).toMatchObject({ id: 'l1', status: 'active', flags: [{ code: 'price_land_too_low', detail: null }] });
    expect(res.items[1]).toMatchObject({ id: 'l2', status: 'pending', flags: [] });
    expect(res.items[0]).not.toHaveProperty('cursorTs');
  });

  it("'pre' pending queue: only pending listings", async () => {
    const { fake, svc } = make([[]], 'pre');
    await svc.pending();
    const where = whereOf(fake.callsOf(0));
    expect(where).toContain('pending');
    expect(where).not.toContain('exists');
  });

  it('recent: live listings, newest first, with a cursor for the next page', async () => {
    const rows = Array.from({ length: 31 }, (_, i) => item(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, 'active'));
    const { fake, svc } = make([rows, []]);
    const res = await svc.recent();
    expect(whereOf(fake.callsOf(0))).toContain('active');
    expect(fake.callsOf(0).find((c) => c.method === 'orderBy')?.args.map((a) => sqlText(a))).toEqual([
      expect.stringContaining('desc'), expect.stringContaining('desc'),
    ]);
    expect(res.items).toHaveLength(30);
    expect(res.nextCursor).toEqual(expect.any(String));
  });

  it('refuses a tampered cursor', async () => {
    const { svc } = make([]);
    await expect(svc.recent('nonsense')).rejects.toMatchObject({ response: { code: 'cursor_invalid' } });
  });
});
