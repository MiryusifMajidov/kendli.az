import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ContactService } from './contact.service.js';

function make(ownerId: string) {
  const values = vi.fn((_row: { type: string; viewerHash: string }) => Promise.resolve());
  const row = { ownerId, phone: '+994501234567', isDemo: false };
  const db = {
    select: () => ({ from: () => ({ innerJoin: () => ({ where: () => Promise.resolve([row]) }) }) }),
    insert: () => ({ values }),
  };
  const redis = { incr: () => Promise.resolve(1), expire: () => Promise.resolve(1) };
  return { values, service: new ContactService(db as never, redis as never, { get: () => 'secret' } as never) };
}

describe('ContactService.reveal', () => {
  it('stores a salted viewer code that cannot be matched to an address', async () => {
    const { values, service } = make('seller');
    await service.reveal('l1', { ip: '10.0.0.1', channel: 'phone' });
    const saved = values.mock.calls[0]![0];
    expect(saved.type).toBe('phone_click');
    expect(saved.viewerHash).toMatch(/^[0-9a-f]{64}$/);
    expect(saved.viewerHash).not.toBe(createHash('sha256').update('ip:10.0.0.1').digest('hex'));
  });

  it('does not count the owner', async () => {
    const { values, service } = make('seller');
    await service.reveal('l1', { userId: 'seller', ip: '10.0.0.1', channel: 'phone' });
    expect(values).not.toHaveBeenCalled();
  });
});
