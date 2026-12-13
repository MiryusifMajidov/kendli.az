import { describe, expect, it } from 'vitest';
import { UPLOAD_QUOTAS } from './media.helpers.js';
import { UploadQuotaService } from './upload-quota.service.js';

/** In-memory stand-in for the two Redis calls the quota uses. */
function fakeRedis() {
  const store = new Map<string, number>();
  const redis = {
    multi() {
      const ops: (() => [null, number])[] = [];
      const tx = {
        incrby(key: string, by: number) {
          ops.push(() => {
            store.set(key, (store.get(key) ?? 0) + by);
            return [null, store.get(key)!];
          });
          return tx;
        },
        expire() {
          ops.push(() => [null, 1]);
          return tx;
        },
        exec: async () => ops.map((op) => op()),
      };
      return tx;
    },
    async decrby(key: string, by: number) {
      store.set(key, (store.get(key) ?? 0) - by);
      return store.get(key);
    },
  };
  return { redis: redis as never, store };
}

describe('UploadQuotaService', () => {
  it('charges listing photo uploads per photo and refuses past the hourly quota', async () => {
    const { redis } = fakeRedis();
    const quota = new UploadQuotaService(redis);
    for (let i = 0; i < UPLOAD_QUOTAS.listingPhotos / 10; i++) await quota.take('listingPhotos', 'u1', 10);
    await expect(quota.take('listingPhotos', 'u1', 1)).rejects.toMatchObject({ status: 429 });
  });
  it('does not charge a refused batch, so a smaller one still fits', async () => {
    const { redis, store } = fakeRedis();
    const quota = new UploadQuotaService(redis);
    await quota.take('listingPhotos', 'u1', UPLOAD_QUOTAS.listingPhotos - 2);
    await expect(quota.take('listingPhotos', 'u1', 5)).rejects.toMatchObject({ status: 429 });
    await quota.take('listingPhotos', 'u1', 2);
    expect([...store.values()][0]).toBe(UPLOAD_QUOTAS.listingPhotos);
  });
  it('keeps counting requests for other kinds', async () => {
    const { redis } = fakeRedis();
    const quota = new UploadQuotaService(redis);
    for (let i = 0; i < UPLOAD_QUOTAS.avatar; i++) await quota.take('avatar', 'u1');
    await expect(quota.take('avatar', 'u1')).rejects.toMatchObject({ status: 429 });
  });
});
