import { describe, expect, it, vi } from 'vitest';
import { Events } from '../common/events.js';
import type { ModerationMode } from '../config/env.js';
import { fakeDb } from '../testing/fake-db.js';
import { CreateListing } from './listings.dto.js';
import { ListingsService } from './listings.service.js';

const config = (mode: ModerationMode) => ({ get: () => mode }) as never;

/** Rate limiter double: `hits` is what INCR returns for this attempt. */
const redis = (hits = 1) => {
  const chain = { incr: () => chain, expire: () => chain, exec: async () => [[null, hits], [null, 1]] };
  return { multi: () => chain } as never;
};

const create = async (body: unknown, mode: ModerationMode = 'post', results?: unknown[], hits?: number) => {
  const status = mode === 'post' ? 'active' : 'pending';
  const fake = fakeDb(results ?? [[{ id: 'l1', status }], []]);
  const emit = vi.fn();
  const res = await new ListingsService(fake.db, { emit } as never, redis(hits), config(mode)).create('u1', CreateListing.parse(body));
  const valuesCalls = fake.calls.filter((c) => c.method === 'values').map((c) => c.args[0] as Record<string, unknown>);
  return { res, values: valuesCalls[0], details: valuesCalls[1], emit, fake };
};

const land = { category: 'land', title: 'Torpaq sahəsi', unit: 'sot', land: {}, priceMode: 'unit', amountQ: 50_000, quantity: 20 };
/** About 42 m × 44.5 m near Şamaxı (≈ 18.8 sot). */
const plot: [number, number][] = [[48.6, 40.6], [48.6005, 40.6], [48.6005, 40.6004], [48.6, 40.6004]];

describe('ListingsService.create', () => {
  it('stores a negotiable service with null prices and price_mode negotiable', async () => {
    const { res, values, emit } = await create({
      category: 'service', title: 'Biçin xidməti', unit: 'ha', priceMode: 'negotiable', service: {},
    });
    expect(res).toEqual({ id: 'l1', status: 'active' });
    expect(values).toMatchObject({ priceMode: 'negotiable', priceTotalQ: null, priceUnitQ: null, quantity: null, unit: 'ha' });
    expect(emit).toHaveBeenCalled();
  });

  it('stores the price mode the seller typed', async () => {
    const { values } = await create(land);
    expect(values).toMatchObject({ priceMode: 'unit', priceTotalQ: 1_000_000, priceUnitQ: 50_000, quantity: '20' });
  });
});

describe('ListingsService.create limits and retries', () => {
  const clientId = '0b9f3a52-6f0e-4d0c-9a51-0d6f3b1f2c11';
  const saved = { id: 'l0', status: 'active' };

  it('allows 30 listings a day and answers 429 above that', async () => {
    await expect(create(land, 'post', undefined, 30)).resolves.toBeDefined();
    await expect(create(land, 'post', undefined, 31)).rejects.toMatchObject({ status: 429, response: { code: 'listing_rate_limited' } });
  });

  it('stores the client id of a new draft', async () => {
    const { res, values } = await create({ ...land, clientId }, 'post', [[], [{ id: 'l1', status: 'active' }], []]);
    expect(res).toEqual({ id: 'l1', status: 'active' });
    expect(values).toMatchObject({ clientId });
  });

  it('returns the first listing for a repeated client id, even over the daily limit', async () => {
    const { res, values, emit } = await create({ ...land, clientId }, 'post', [[saved]], 31);
    expect(res).toEqual(saved);
    expect(values).toBeUndefined();
    expect(emit).not.toHaveBeenCalled();
  });

  it('returns the first listing when both sends arrive at once', async () => {
    const { res, details, emit } = await create({ ...land, clientId }, 'post', [[], [], [saved]]);
    expect(res).toEqual(saved);
    expect(details).toBeUndefined();
    expect(emit).not.toHaveBeenCalled();
  });

  it('refuses a client id that is not a uuid', () => {
    expect(CreateListing.safeParse({ ...land, clientId: 'abc' }).success).toBe(false);
  });
});

describe('ListingsService.create moderation mode', () => {
  it("'post': inserts the listing active and announces it like an approval", async () => {
    const { values, emit } = await create(land, 'post');
    expect(values).toMatchObject({ status: 'active' });
    expect(values.bumpedAt).toBeInstanceOf(Date);
    expect(emit).toHaveBeenCalledWith(Events.ListingCreated, { listingId: 'l1', userId: 'u1' });
    // Notifications ("Elanınız dərc olundu") and saved-search matching both listen to ListingApproved.
    expect(emit).toHaveBeenCalledWith(Events.ListingApproved, { listingId: 'l1', userId: 'u1' });
  });

  it("'pre': inserts the listing pending and only runs the automatic checks", async () => {
    const { values, emit } = await create(land, 'pre');
    expect(values).toMatchObject({ status: 'pending' });
    expect(values).not.toHaveProperty('bumpedAt');
    expect(emit).toHaveBeenCalledWith(Events.ListingCreated, { listingId: 'l1', userId: 'u1' });
    expect(emit).not.toHaveBeenCalledWith(Events.ListingApproved, expect.anything());
  });
});

describe('ListingsService.create land boundary', () => {
  it('stores the polygon and uses its centroid when no pin was placed', async () => {
    const { values, details, fake } = await create({ ...land, boundary: plot }, 'post', [
      { rows: [{ valid: true, lng: 48.60025, lat: 40.6002 }] },
      [{ id: 'l1', status: 'active' }],
      [],
    ]);
    expect(fake.callsOf(0)[0].method).toBe('execute');
    expect(values.location).toEqual({ x: 48.60025, y: 40.6002 });
    expect(details).toHaveProperty('boundary');
  });

  it('keeps the pin the seller placed', async () => {
    const { values } = await create({ ...land, boundary: plot, location: { lat: 40.61, lng: 48.61 } }, 'post', [
      { rows: [{ valid: true, lng: 48.60025, lat: 40.6002 }] },
      [{ id: 'l1', status: 'active' }],
      [],
    ]);
    expect(values.location).toEqual({ x: 48.61, y: 40.61 });
  });

  it('rejects a self-intersecting polygon with invalid_boundary', async () => {
    // Uneven figure-eight: its lobes do not cancel out, so only PostGIS can tell it is invalid.
    const bowtie: [number, number][] = [[48.6, 40.6], [48.602, 40.602], [48.602, 40.6], [48.6, 40.601]];
    await expect(create({ ...land, boundary: bowtie }, 'post', [{ rows: [{ valid: false, lng: 0, lat: 0 }] }]))
      .rejects.toMatchObject({ response: { code: 'invalid_boundary', reason: 'self_intersecting' } });
  });

  it('rejects a polygon outside Azerbaijan before touching the database', async () => {
    const tbilisi: [number, number][] = [[44.8, 41.7], [44.81, 41.7], [44.81, 42.0]];
    const fake = fakeDb([]);
    await expect(
      new ListingsService(fake.db, { emit: vi.fn() } as never, redis(), config('post')).create('u1', CreateListing.parse({ ...land, boundary: tbilisi })),
    ).rejects.toMatchObject({ response: { code: 'invalid_boundary', reason: 'outside_azerbaijan' } });
    expect(fake.executed()).toBe(0);
  });
});
