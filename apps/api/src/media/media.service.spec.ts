import { DeleteObjectsCommand, S3Client } from '@aws-sdk/client-s3';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MediaService } from './media.service.js';

const make = (reply: () => Promise<unknown>) => {
  const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation(reply as never);
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  return { send, media: new MediaService({ get: () => 'http://storage.test' } as never) };
};

afterEach(() => vi.restoreAllMocks());

describe('MediaService deletes', () => {
  it('the strict delete throws on a failed request and on a refused key', async () => {
    await expect(make(() => Promise.reject(new Error('down'))).media.deleteManyStrict(['a'])).rejects.toThrow('down');
    await expect(make(() => Promise.resolve({ Errors: [{ Code: 'InternalError' }] })).media.deleteManyStrict(['a'])).rejects.toThrow('InternalError');
  });

  it('the best-effort delete swallows both, and neither sends an empty request', async () => {
    const { send, media } = make(() => Promise.resolve({ Errors: [{ Code: 'InternalError' }] }));
    await media.deleteMany([]);
    expect(send).not.toHaveBeenCalled();
    await expect(media.deleteMany(['a'])).resolves.toBeUndefined();
    expect(send.mock.calls[0]![0]).toBeInstanceOf(DeleteObjectsCommand);
  });
});

describe('MediaService.listPages', () => {
  it('follows continuation tokens', async () => {
    const replies = [
      { Contents: [{ Key: 'p/a', LastModified: new Date(1) }], IsTruncated: true, NextContinuationToken: 't' },
      { Contents: [{ Key: 'p/b' }], IsTruncated: false },
    ];
    const { send, media } = make(() => Promise.resolve(replies.shift()));
    const pages = [];
    for await (const page of media.listPages('p/')) pages.push(page);
    expect(pages).toEqual([[{ key: 'p/a', lastModified: new Date(1) }], [{ key: 'p/b', lastModified: null }]]);
    expect(send.mock.calls.map((c) => c[0].input)).toMatchObject([{ Prefix: 'p/' }, { Prefix: 'p/', ContinuationToken: 't' }]);
  });
});

describe('MediaService.put', () => {
  // Caddy adds no cache header of its own, so the stored value is what browsers get.
  it.each([
    ['listings/l1/a.webp', 'public, max-age=31536000, immutable'],
    ['private/verification/u1/a.webp', 'private, no-store'],
  ])('stores %s with "%s"', async (key, cacheControl) => {
    const { send, media } = make(() => Promise.resolve({}));
    await media.put(key, Buffer.from('x'), 'image/webp');
    expect(send.mock.calls[0]![0].input).toMatchObject({ Key: key, CacheControl: cacheControl });
  });
});
