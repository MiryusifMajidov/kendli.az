import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '../testing/fake-db.js';
import { NotificationsListener } from './notifications.listener.js';

describe('NotificationsListener.onPriceDropped', () => {
  it('alerts the savers of a listing at most once a day', async () => {
    const savers = { rows: [{ id: 'u2', lang: 'az', title: 'Traktor' }] };
    const fake = fakeDb([savers, savers]);
    const notify = vi.fn(async () => undefined);
    const set = vi.fn().mockResolvedValueOnce('OK').mockResolvedValue(null);
    const listener = new NotificationsListener(fake.db, { notify } as never, { set } as never);
    const drop = { listingId: 'l1', oldTotalQ: 100_000, newTotalQ: 99_900 };
    await listener.onPriceDropped(drop);
    await listener.onPriceDropped(drop);
    expect(set).toHaveBeenCalledWith('price-drop:l1', '1', 'EX', 86_400, 'NX');
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
