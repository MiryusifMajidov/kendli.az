import { describe, expect, it, vi } from 'vitest';
import { MediaController } from './media.controller.js';

const make = (epoch: string | null = null) => {
  const list = vi.fn(() => Promise.resolve([]));
  const verifyAsync = (token: string) => (token === 'good' ? Promise.resolve({ sub: 'u1' }) : Promise.reject(new Error('expired')));
  return { list, controller: new MediaController({ list } as never, {} as never, {} as never, { verifyAsync } as never, { get: async () => epoch } as never) };
};

describe('GET /media/listings/:id/photos', () => {
  it('treats a missing token as a guest and a valid one as the user', async () => {
    const { list, controller } = make();
    await controller.listPhotos('l1', undefined);
    await controller.listPhotos('l1', 'Bearer good');
    expect(list.mock.calls).toEqual([['l1', null], ['l1', 'u1']]);
  });

  it('answers 401 to a token from before the user signed out everywhere', async () => {
    await expect(make('1').controller.listPhotos('l1', 'Bearer good')).rejects.toMatchObject({ status: 401 });
  });

  it('answers 401 to a token that fails verification', async () => {
    const { controller } = make();
    await expect(controller.listPhotos('l1', 'Bearer old')).rejects.toMatchObject({ status: 401, response: { code: 'token_invalid' } });
  });
});
