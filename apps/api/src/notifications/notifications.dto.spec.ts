import { PrefBody, PushTokenBody, PushTokenParam, decodeCursor, encodeCursor } from './notifications.dto.js';
import { prefsToMap } from './notifications.service.js';

describe('inbox cursor', () => {
  it('round-trips and rejects tampered input', () => {
    const c = { c: '2026-03-10T10:00:00.123Z', id: '7d1e7d0c-2f3a-4c55-9a1b-0d2b3c4d5e6f' };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(decodeCursor('not-a-cursor')).toBeNull();
    // Postgres keeps microseconds; the cursor must carry them so rows in the same millisecond are not skipped.
    const micro = { c: '2026-03-10T10:00:00.123456Z', id: c.id };
    expect(decodeCursor(encodeCursor(micro))).toEqual(micro);
    expect(decodeCursor(Buffer.from(JSON.stringify({ c: 'x', id: '1' })).toString('base64url'))).toBeNull();
  });
});

describe('validation', () => {
  it('accepts known pref types only', () => {
    expect(PrefBody.safeParse({ type: 'price_dropped', enabled: false }).success).toBe(true);
    expect(PrefBody.safeParse({ type: 'spam', enabled: false }).success).toBe(false);
  });

  it('bounds push tokens and platforms', () => {
    expect(PushTokenBody.safeParse({ token: 'abc:DEF_123-x', platform: 'android' }).success).toBe(true);
    expect(PushTokenBody.safeParse({ token: 'a'.repeat(401), platform: 'android' }).success).toBe(false);
    expect(PushTokenBody.safeParse({ token: 'abc', platform: 'symbian' }).success).toBe(false);
    expect(PushTokenParam.safeParse('abc/../x').success).toBe(false);
    // Anything accepted on save must also be deletable through the path param.
    expect(PushTokenBody.safeParse({ token: 'abc/x y', platform: 'web' }).success).toBe(false);
    expect(PushTokenBody.parse({ token: '  abc:1  ', platform: 'ios' }).token).toBe('abc:1');
  });
});

describe('prefsToMap', () => {
  it('treats missing rows as enabled', () => {
    const map = prefsToMap([{ type: 'price_dropped', enabled: false }]);
    expect(map.price_dropped).toBe(false);
    expect(map.message).toBe(true);
    expect(map.saved_search).toBe(true);
  });
});
