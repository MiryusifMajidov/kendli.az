import type { ConfigService } from '@nestjs/config';
import type { Redis } from 'ioredis';
import { createLocalJWKSet, errors, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';
import { getTableName, type Table } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env.js';
import { fakeDb } from '../testing/fake-db.js';
import type { AppleTokensService } from './apple-tokens.service.js';
import { AuthController } from './auth.controller.js';
import { AuthEvents } from './auth.events.js';
import { verifyIdToken } from './id-token.js';
import { IdentitiesService } from './identities.service.js';
import { createOtpSender } from './otp-sender.js';
import type { OtpService } from './otp.service.js';
import type { TokensService } from './tokens.service.js';

const CLIENT = 'web.apps.googleusercontent.com';

describe('verifyIdToken', () => {
  let key: CryptoKey;
  let otherKey: CryptoKey;
  let keys: JWTVerifyGetKey;

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    key = pair.privateKey;
    otherKey = (await generateKeyPair('RS256')).privateKey;
    keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' }] });
  });

  const token = (claims: Record<string, unknown> = {}, opts: { exp?: number; key?: CryptoKey } = {}) =>
    new SignJWT({ iss: 'https://accounts.google.com', aud: CLIENT, sub: '42', email: 'a@b.az', email_verified: true, name: ' Əli ', ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setIssuedAt()
      .setExpirationTime(opts.exp ?? Math.floor(Date.now() / 1000) + 600)
      .sign(opts.key ?? key);
  const refused = { status: 401, response: { code: 'google_token_invalid' } };

  it('accepts a token Google issued for this app', async () => {
    expect(await verifyIdToken('google', await token(), [CLIENT], keys)).toEqual({ subject: '42', email: 'a@b.az', name: 'Əli' });
  });
  it('ignores an unverified email', async () => {
    expect((await verifyIdToken('google', await token({ email_verified: false }), [CLIENT], keys)).email).toBeNull();
  });
  it('refuses tokens for another app, issuer or key, and expired or malformed ones', async () => {
    const bad = [
      await token({ aud: 'other.apps.googleusercontent.com' }),
      await token({ iss: 'https://evil.example' }),
      await token({}, { key: otherKey }),
      await token({}, { exp: Math.floor(Date.now() / 1000) - 60 }),
      'not-a-token-at-all-really',
    ];
    for (const t of bad) await expect(verifyIdToken('google', t, [CLIENT], keys)).rejects.toMatchObject(refused);
  });
  it('accepts any of our own Google client ids', async () => {
    await expect(verifyIdToken('google', await token({ aud: 'ios.apps.googleusercontent.com' }), [CLIENT, 'ios.apps.googleusercontent.com'], keys)).resolves.toMatchObject({ subject: '42' });
  });
  it('checks Apple tokens against Apple, not Google', async () => {
    const claims = { iss: 'https://appleid.apple.com', aud: 'az.sifte.app', email_verified: 'true', name: undefined };
    await expect(verifyIdToken('apple', await token(claims), ['az.sifte.app'], keys)).resolves.toEqual({ subject: '42', email: 'a@b.az', name: null });
    await expect(verifyIdToken('apple', await token({ aud: 'az.sifte.app' }), ['az.sifte.app'], keys)).rejects.toMatchObject({ response: { code: 'apple_token_invalid' } });
    await expect(verifyIdToken('google', await token(claims), ['az.sifte.app'], keys)).rejects.toMatchObject(refused);
  });
  it('reports an unreachable key server as temporary', async () => {
    for (const e of [new TypeError('fetch failed'), new errors.JWKSTimeout(), new errors.JOSEError('Expected 200 OK')]) {
      const failing: JWTVerifyGetKey = () => Promise.reject(e);
      await expect(verifyIdToken('google', await token(), [CLIENT], failing)).rejects.toMatchObject({ status: 503 });
    }
  });
});

describe('IdentitiesService', () => {
  const google = { subject: '42', email: 'a@b.az' };
  /** fakeDb has no transactions: run the callback on the same double. */
  const make = (results: unknown[]) => {
    const fake = fakeDb(results);
    const db = new Proxy(fake.db as object, {
      get: (t, p) => (p === 'transaction' ? (fn: (tx: unknown) => unknown) => fn(fake.db) : Reflect.get(t, p)),
    });
    return new IdentitiesService(db as never);
  };

  it('returns the linked user', async () => {
    await expect(make([[{ userId: 'u1', blockedAt: null }]]).signIn('google', google)).resolves.toEqual({ userId: 'u1', isNewUser: false });
  });
  it('creates a user on the first sign-in', async () => {
    await expect(make([[], [{ id: 'u2' }], [{ userId: 'u2' }]]).signIn('google', google)).resolves.toEqual({ userId: 'u2', isNewUser: true });
  });
  it('uses the first account when two sign-ins race', async () => {
    const r = make([[], [{ id: 'u3' }], [], [{ userId: 'u2', blockedAt: null }]]).signIn('google', google);
    await expect(r).resolves.toEqual({ userId: 'u2', isNewUser: false });
  });
  it('refuses a blocked user', async () => {
    await expect(make([[{ userId: 'u1', blockedAt: new Date() }]]).signIn('google', google)).rejects.toMatchObject({ status: 403 });
  });
});

describe('AuthController switches', () => {
  const controller = (env: Partial<Env>) =>
    new AuthController(
      {} as OtpService, {} as TokensService, fakeDb([]).db, {} as Redis, {} as IdentitiesService,
      { get: (k: keyof Env) => env[k] } as unknown as ConfigService<Env, true>, {} as AppleTokensService, {} as never,
    );
  it('refuses phone login when it is off', async () => {
    const c = controller({ PHONE_LOGIN: 'off' });
    expect(() => c.request({ phone: '0501234567', channel: 'sms' }, '1.1.1.1')).toThrow(expect.objectContaining({ status: 404 }));
    await expect(c.verify({ phone: '0501234567', code: '1234' })).rejects.toMatchObject({ response: { code: 'phone_login_disabled' } });
  });
  it('refuses Google and Apple login when they are not set up', async () => {
    await expect(controller({}).apple({ idToken: 'x'.repeat(30) })).rejects.toMatchObject({ response: { code: 'apple_login_disabled' } });
    await expect(controller({}).google({ idToken: 'x'.repeat(30) })).rejects.toMatchObject({ response: { code: 'google_login_disabled' } });
  });
});

describe('AuthController.logoutAll', () => {
  it('ends the sessions, forgets the push tokens and closes the sockets', async () => {
    const fake = fakeDb([[]]);
    const revokeAll = vi.fn(() => Promise.resolve());
    const emit = vi.fn();
    const c = new AuthController(
      {} as OtpService, { revokeAll } as never, fake.db, {} as Redis, {} as IdentitiesService,
      {} as ConfigService<Env, true>, {} as AppleTokensService, { emit } as never,
    );
    await expect(c.logoutAll('u1')).resolves.toEqual({ ok: true });
    expect(revokeAll).toHaveBeenCalledWith('u1');
    expect(getTableName(fake.arg(0, 'delete') as Table)).toBe('push_tokens');
    expect(emit).toHaveBeenCalledWith(AuthEvents.SessionsEnded, { userId: 'u1' });
  });
});

describe('createOtpSender', () => {
  const env = { PHONE_LOGIN: 'on', APP_ENV: 'staging', OTP_SMS_PROVIDER: 'console', OTP_WHATSAPP_PROVIDER: 'console' } as const;
  it('stops startup when real codes are expected but nothing can send them', () => {
    expect(() => createOtpSender({ ...env, APP_ENV: 'production', OTP_SMS_PROVIDER: 'http', OTP_WHATSAPP_PROVIDER: 'meta' })).toThrow(/No real login code sender/);
    expect(() => createOtpSender({ ...env, OTP_SMS_PROVIDER: 'http' })).toThrow(/No real login code sender/);
  });
  it('is fine on staging, and in production with phone login off', () => {
    expect(createOtpSender(env)).toBeTruthy();
    expect(createOtpSender({ ...env, PHONE_LOGIN: 'off', APP_ENV: 'production' })).toBeTruthy();
  });
});
