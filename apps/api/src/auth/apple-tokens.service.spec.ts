import type { ConfigService } from '@nestjs/config';
import { decodeJwt, decodeProtectedHeader, exportPKCS8, generateKeyPair } from 'jose';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env.js';
import { AppleTokensService } from './apple-tokens.service.js';

describe('AppleTokensService', () => {
  let env: Partial<Env>;
  const service = (e: Partial<Env> = env) => new AppleTokensService({ get: (k: keyof Env) => e[k] } as unknown as ConfigService<Env, true>);

  beforeAll(async () => {
    const pem = await exportPKCS8((await generateKeyPair('ES256', { extractable: true })).privateKey);
    env = { APPLE_BUNDLE_ID: 'az.sifte.app', APPLE_TEAM_ID: 'TEAM', APPLE_KEY_ID: 'KEY', APPLE_PRIVATE_KEY: pem.replace(/\n/g, '\\n') };
  });
  afterEach(() => vi.unstubAllGlobals());

  it('swaps the code for a refresh token with a secret Apple accepts', async () => {
    const fetchFn = vi.fn((_url: string, _init: { body: URLSearchParams }) => Promise.resolve(Response.json({ refresh_token: 'r1' })));
    vi.stubGlobal('fetch', fetchFn);
    await expect(service().exchange('c1')).resolves.toBe('r1');
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://appleid.apple.com/auth/token');
    expect(Object.fromEntries(init.body)).toMatchObject({ client_id: 'az.sifte.app', code: 'c1', grant_type: 'authorization_code' });
    const secret = init.body.get('client_secret')!;
    expect(decodeProtectedHeader(secret)).toMatchObject({ alg: 'ES256', kid: 'KEY' });
    expect(decodeJwt(secret)).toMatchObject({ iss: 'TEAM', sub: 'az.sifte.app', aud: 'https://appleid.apple.com' });
  });

  it('revokes a refresh token', async () => {
    const fetchFn = vi.fn((_url: string, _init: { body: URLSearchParams }) => Promise.resolve(new Response()));
    vi.stubGlobal('fetch', fetchFn);
    await service().revoke('r1');
    expect(fetchFn.mock.calls[0]![0]).toBe('https://appleid.apple.com/auth/revoke');
    expect(fetchFn.mock.calls[0]![1].body.get('token')).toBe('r1');
  });

  it('never throws, and stays silent without a key', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
    await expect(service().exchange('c1')).resolves.toBeNull();
    const unused = vi.fn();
    vi.stubGlobal('fetch', unused);
    await expect(service({ APPLE_BUNDLE_ID: 'az.sifte.app' }).exchange('c1')).resolves.toBeNull();
    expect(unused).not.toHaveBeenCalled();
  });
});
