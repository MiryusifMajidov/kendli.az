import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../testing/fake-db.js';
import { AdminListingsService } from './admin-listings.service.js';

describe('AdminListingsService rejection reason', () => {
  it('stores the reason on reject', async () => {
    const fake = fakeDb([[{ userId: 'u1' }]]);
    await new AdminListingsService(fake.db, { emit: vi.fn() } as never).reject('l1', { reason: 'Saxta elan' });
    expect(fake.arg(0, 'set')).toMatchObject({ status: 'rejected', rejectionReason: 'Saxta elan' });
  });
  it('clears it on approve', async () => {
    const fake = fakeDb([[{ id: 'l1', userId: 'u1' }], []]);
    await new AdminListingsService(fake.db, { emit: vi.fn() } as never).approve('l1');
    expect(fake.arg(0, 'set')).toMatchObject({ status: 'active', rejectionReason: null });
  });
});
