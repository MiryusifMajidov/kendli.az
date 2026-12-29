import { afterEach, describe, expect, it, vi } from 'vitest';
import { HEALTH_TIMEOUT_MS, HealthController } from './health.controller.js';

const make = (execute: () => Promise<unknown>, ping: () => Promise<unknown>) =>
  new HealthController({ execute } as never, { ping } as never);
const up = () => Promise.resolve('ok');
const down = () => Promise.reject(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
const degraded = { status: 503, response: { status: 'degraded' } };

describe('HealthController', () => {
  afterEach(() => void vi.useRealTimers());

  it('is ok when the database and redis answer', async () => {
    await expect(make(up, up).check()).resolves.toMatchObject({ status: 'ok' });
  });

  it('answers 503 without details when either is down', async () => {
    await expect(make(down, up).check()).rejects.toMatchObject(degraded);
    await expect(make(up, down).check()).rejects.toMatchObject(degraded);
  });

  it('answers 503 when a connection hangs', async () => {
    vi.useFakeTimers();
    const result = expect(make(up, () => new Promise(() => undefined)).check()).rejects.toMatchObject(degraded);
    await vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS);
    await result;
  });
});
