import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Release stage. 'staging' runs production builds before SMS/WhatsApp contracts exist; 'production' requires real providers. */
  APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  PUBLIC_WEB_URL: z.string().url().default('http://localhost:3001'),
  /** OAuth "Web application" client id. Google sign-in is offered on every client once it is set. */
  GOOGLE_WEB_CLIENT_ID: z.string().regex(/\.apps\.googleusercontent\.com$/, 'must end with .apps.googleusercontent.com').optional(),
  /** OAuth "iOS" client id, for Google sign-in in the iPhone app. */
  GOOGLE_IOS_CLIENT_ID: z.string().regex(/\.apps\.googleusercontent\.com$/, 'must end with .apps.googleusercontent.com').optional(),
  /** Bundle id of the iPhone app, e.g. az.sifte.app. Sign in with Apple is offered there once it is set. */
  APPLE_BUNDLE_ID: z.string().min(3).optional(),
  /** Key for Sign in with Apple (developer.apple.com → Keys): needed to revoke Apple tokens when an account is deleted. */
  APPLE_TEAM_ID: z.string().length(10).optional(),
  APPLE_KEY_ID: z.string().length(10).optional(),
  /** Contents of the .p8 file on one line, with \\n for line breaks. */
  APPLE_PRIVATE_KEY: z.string().includes('PRIVATE KEY').optional(),
  /** Login by phone number and code. Off until an SMS / WhatsApp sender exists. */
  PHONE_LOGIN: z.enum(['on', 'off']).default('off'),
  /** Who delivers login codes. `console` only logs them and is refused in production. */
  OTP_SMS_PROVIDER: z.enum(['console', 'http']).default('console'),
  OTP_WHATSAPP_PROVIDER: z.enum(['console', 'meta']).default('console'),
  /**
   * Until an SMS/WhatsApp contract exists: every number gets this 4-digit code and nothing is sent.
   * Defaults to 1234 outside production; set to 'off' to send real random codes. Refused in production.
   */
  OTP_FIXED_CODE: z.union([z.string().regex(/^\d{4}$/), z.literal('off')]).optional(),
  /** S3-compatible object storage (SeaweedFS). Public objects are served by Caddy under S3_PUBLIC_BASE. */
  S3_ENDPOINT: z.string().url().default('http://localhost:8333'),
  S3_BUCKET: z.string().default('sifte-media'),
  S3_ACCESS_KEY: z.string().default('sifte_dev'),
  S3_SECRET_KEY: z.string().default('sifte_dev_secret'),
  /** Defaults to /media/<S3_BUCKET>, which is where Caddy serves it. */
  S3_PUBLIC_BASE: z.string().default(''),
  TRANSLATE_PROVIDER: z.enum(['none', 'google']).default('none'),
  GOOGLE_TRANSLATE_KEY: z.string().optional(),
  /** Firebase service account JSON (one line). Without it pushes are only logged. */
  FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
  /** Public Firebase client values of the Android app, handed out by GET /config. Push stays off in the app until all are set. */
  FCM_ANDROID_APP_ID: z.string().optional(),
  FCM_ANDROID_API_KEY: z.string().optional(),
  FCM_SENDER_ID: z.string().optional(),
  /** 'off': the site is free, VIP and bump are hidden and cannot be bought. */
  PAYMENT_PROVIDER: z.enum(['off', 'test', 'bank']).default('off'),
  PAYMENT_WEBHOOK_SECRET: z.string().default('dev-webhook-secret-change-me'),
  /**
   * 'post' (default): listings go live the moment they are posted, automatic checks only flag them and
   * moderators remove bad ones afterwards. 'pre': new and re-worded listings wait in 'pending' for approval.
   */
  MODERATION_MODE: z.enum(['post', 'pre']).default('post'),
});

export type Env = z.infer<typeof EnvSchema>;
export type ModerationMode = Env['MODERATION_MODE'];

/** Login code for every number until an SMS/WhatsApp provider is contracted. */
export const DEFAULT_OTP_FIXED_CODE = '1234';

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment:\n${issues}`);
  }
  const env = parsed.data;
  env.S3_PUBLIC_BASE ||= `/media/${env.S3_BUCKET}`;
  if (env.APP_ENV === 'production' && env.PHONE_LOGIN === 'off' && !env.GOOGLE_WEB_CLIENT_ID) {
    throw new Error('Nobody could sign in: set GOOGLE_WEB_CLIENT_ID or PHONE_LOGIN=on');
  }
  if (env.APP_ENV === 'production' && env.PHONE_LOGIN === 'on' && (env.OTP_SMS_PROVIDER === 'console' || env.OTP_WHATSAPP_PROVIDER === 'console')) {
    throw new Error('Console OTP providers are not allowed in production');
  }
  if (env.APP_ENV === 'production' && env.OTP_FIXED_CODE && env.OTP_FIXED_CODE !== 'off') {
    throw new Error('OTP_FIXED_CODE is not allowed in production');
  }
  // No SMS/WhatsApp contract yet: outside production every number logs in with 1234 unless set to 'off'.
  if (env.OTP_FIXED_CODE === 'off') env.OTP_FIXED_CODE = undefined;
  else if (env.APP_ENV !== 'production') env.OTP_FIXED_CODE ??= DEFAULT_OTP_FIXED_CODE;
  if (env.PAYMENT_PROVIDER !== 'off' && env.APP_ENV !== 'development' && (env.PAYMENT_WEBHOOK_SECRET.length < 32 || env.PAYMENT_WEBHOOK_SECRET.startsWith('dev-'))) {
    throw new Error('PAYMENT_WEBHOOK_SECRET must be a real secret of at least 32 characters outside development');
  }
  if (env.APP_ENV === 'production' && env.PAYMENT_PROVIDER === 'test') {
    throw new Error('The test payment provider is not allowed in production');
  }
  return env;
}
