import { createVerify, generateKeyPairSync } from 'node:crypto';
import {
  FcmPushSender, buildFcmJwtClaims, isUnregistered, parseServiceAccount, signRs256Jwt, type FcmServiceAccount,
} from './fcm-push-sender.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

const account: FcmServiceAccount = {
  project_id: 'sifte-test',
  client_email: 'push@sifte-test.iam.gserviceaccount.com',
  private_key: privateKey,
};

describe('buildFcmJwtClaims', () => {
  it('builds a one-hour assertion for the FCM scope', () => {
    expect(buildFcmJwtClaims(account, 1_000)).toEqual({
      iss: account.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_000,
      exp: 4_600,
    });
  });

  it('uses the token_uri from the service account when present', () => {
    expect(buildFcmJwtClaims({ ...account, token_uri: 'https://example.test/token' }, 0).aud).toBe('https://example.test/token');
  });
});

describe('signRs256Jwt', () => {
  it('produces a verifiable RS256 JWT', () => {
    const jwt = signRs256Jwt(buildFcmJwtClaims(account, 1_000), privateKey);
    const [header, payload, signature] = jwt.split('.');
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString()).iss).toBe(account.client_email);
    const ok = createVerify('RSA-SHA256').update(`${header}.${payload}`).verify(publicKey, Buffer.from(signature, 'base64url'));
    expect(ok).toBe(true);
  });
});

describe('parseServiceAccount', () => {
  it('rejects JSON without the required keys', () => {
    expect(() => parseServiceAccount('{"project_id":"x"}')).toThrow(/client_email/);
  });
});

describe('isUnregistered', () => {
  it('treats 404 and UNREGISTERED as dead tokens', () => {
    expect(isUnregistered(404, {})).toBe(true);
    expect(isUnregistered(400, { error: { details: [{ errorCode: 'UNREGISTERED' }] } })).toBe(true);
    expect(isUnregistered(500, { error: { status: 'INTERNAL' } })).toBe(false);
  });
});

describe('FcmPushSender', () => {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('caches the access token across sends and reports dead tokens', async () => {
    const fetchFn = vi.fn(async (url: string | URL | Request, _init?: RequestInit) =>
      String(url).includes('oauth2')
        ? json(200, { access_token: 'at-1', expires_in: 3600 })
        : String(url).includes('messages:send') && fetchFn.mock.calls.length > 2
          ? json(404, { error: { status: 'NOT_FOUND' } })
          : json(200, { name: 'projects/sifte-test/messages/1' }),
    );
    const sender = new FcmPushSender(account, fetchFn as unknown as typeof fetch);
    const msg = { title: 't', body: 'b', data: { type: 'message', conversationId: 'c1' }, channelId: 'messages' as const, tag: 'c1' };

    await expect(sender.send('tok-a', msg)).resolves.toBe('sent');
    await expect(sender.send('tok-b', msg)).resolves.toBe('invalid_token');

    const oauthCalls = fetchFn.mock.calls.filter(([u]) => String(u).includes('oauth2'));
    expect(oauthCalls).toHaveLength(1);
    const sendCall = fetchFn.mock.calls[1];
    expect(String(sendCall[0])).toBe('https://fcm.googleapis.com/v1/projects/sifte-test/messages:send');
    expect((sendCall[1] as RequestInit).headers).toMatchObject({ authorization: 'Bearer at-1' });
    expect(JSON.parse((sendCall[1] as RequestInit).body as string).message).toMatchObject({
      token: 'tok-a',
      data: { type: 'message', conversationId: 'c1' },
      android: { notification: { channel_id: 'messages', tag: 'c1' } },
    });
  });
});
