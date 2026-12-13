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
  /** Who delivers login codes. `console` only logs them and is refused in production. */
  OTP_SMS_PROVIDER: z.enum(['console', 'http']).default('console'),
  OTP_WHATSAPP_PROVIDER: z.enum(['console', 'meta']).default('console'),
});

export type Env = z.infer<typeof EnvSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment:\n${issues}`);
  }
  const env = parsed.data;
  if (env.APP_ENV === 'production' && (env.OTP_SMS_PROVIDER === 'console' || env.OTP_WHATSAPP_PROVIDER === 'console')) {
    throw new Error('Console OTP providers are not allowed in production');
  }
  return env;
}
