import { describe, expect, it } from 'vitest';
import { ClientConfigController } from './client-config.controller.js';

const account = JSON.stringify({ project_id: 'sifte-test', client_email: 'push@sifte.test', private_key: 'not-a-real-key' });
const env = { FCM_ANDROID_APP_ID: '1:123:android:abc', FCM_ANDROID_API_KEY: 'public-key', FCM_SENDER_ID: '123', FCM_SERVICE_ACCOUNT_JSON: account };
const push = (values: Record<string, string | undefined>) =>
  new ClientConfigController({ get: (key: string) => values[key] } as never).get().push;

describe('GET /config push', () => {
  it('hands out only the public Firebase client values', () => {
    expect(push(env)).toEqual({ projectId: 'sifte-test', applicationId: '1:123:android:abc', apiKey: 'public-key', senderId: '123' });
  });

  it.each(Object.keys(env))('is null without %s', (key) => {
    expect(push({ ...env, [key]: undefined })).toBeNull();
    expect(push({ ...env, [key]: '' })).toBeNull();
  });
});
