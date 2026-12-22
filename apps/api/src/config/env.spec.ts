import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'x'.repeat(40),
  S3_ENDPOINT: 'http://localhost:8333',
  S3_BUCKET: 'b',
  S3_ACCESS_KEY: 'k',
  S3_SECRET_KEY: 's',
  PAYMENT_WEBHOOK_SECRET: 'w'.repeat(40),
};

describe('MODERATION_MODE', () => {
  it('defaults to post-moderation (instant publish)', () => {
    expect(validateEnv(base).MODERATION_MODE).toBe('post');
  });
  it('accepts pre and refuses anything else', () => {
    expect(validateEnv({ ...base, MODERATION_MODE: 'pre' }).MODERATION_MODE).toBe('pre');
    expect(() => validateEnv({ ...base, MODERATION_MODE: 'later' })).toThrow(/MODERATION_MODE/);
  });
});

describe('OTP_FIXED_CODE', () => {
  it('is accepted on staging', () => {
    expect(validateEnv({ ...base, APP_ENV: 'staging', OTP_FIXED_CODE: '1234' }).OTP_FIXED_CODE).toBe('1234');
  });
  it('is refused in production even with real providers', () => {
    expect(() =>
      validateEnv({ ...base, APP_ENV: 'production', PHONE_LOGIN: 'on', OTP_SMS_PROVIDER: 'http', OTP_WHATSAPP_PROVIDER: 'meta', PAYMENT_PROVIDER: 'bank', OTP_FIXED_CODE: '1234' }),
    ).toThrow(/OTP_FIXED_CODE/);
  });
  it('defaults to 1234 outside production', () => {
    expect(validateEnv(base).OTP_FIXED_CODE).toBe('1234');
    expect(validateEnv({ ...base, APP_ENV: 'staging' }).OTP_FIXED_CODE).toBe('1234');
  });
  it('can be turned off to send real codes', () => {
    expect(validateEnv({ ...base, APP_ENV: 'staging', OTP_FIXED_CODE: 'off' }).OTP_FIXED_CODE).toBeUndefined();
  });
  it('has no default in production', () => {
    const env = validateEnv({ ...base, APP_ENV: 'production', PHONE_LOGIN: 'on', OTP_SMS_PROVIDER: 'http', OTP_WHATSAPP_PROVIDER: 'meta', PAYMENT_PROVIDER: 'bank' });
    expect(env.OTP_FIXED_CODE).toBeUndefined();
  });
  it('must be four digits', () => {
    expect(() => validateEnv({ ...base, OTP_FIXED_CODE: '12a4' })).toThrow();
  });
});

describe('free first version', () => {
  const google = { GOOGLE_WEB_CLIENT_ID: '1-a.apps.googleusercontent.com' };
  it('starts in production with only Google login and no payments', () => {
    const { PAYMENT_WEBHOOK_SECRET: _unused, ...withoutPayments } = base;
    const env = validateEnv({ ...withoutPayments, ...google, APP_ENV: 'production' });
    expect(env).toMatchObject({ PHONE_LOGIN: 'off', PAYMENT_PROVIDER: 'off' });
    expect(env.OTP_FIXED_CODE).toBeUndefined();
  });
  it('refuses production without any way to sign in', () => {
    expect(() => validateEnv({ ...base, APP_ENV: 'production' })).toThrow(/Nobody could sign in/);
  });
  it('still wants a webhook secret and real OTP providers once those features are on', () => {
    expect(() => validateEnv({ ...base, ...google, APP_ENV: 'production', PAYMENT_PROVIDER: 'bank', PAYMENT_WEBHOOK_SECRET: 'short' })).toThrow(/PAYMENT_WEBHOOK_SECRET/);
    expect(() => validateEnv({ ...base, ...google, APP_ENV: 'production', PHONE_LOGIN: 'on' })).toThrow(/Console OTP/);
  });
});
