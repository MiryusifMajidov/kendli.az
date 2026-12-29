import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import type { Env } from '../config/env.js';
import { parseServiceAccount } from '../notifications/push/fcm-push-sender.js';

/**
 * What this server offers, so the web and the apps show only what works. Lets phone login or promotions be
 * switched on later without releasing new app versions.
 */
@ApiTags('config')
@Controller('config')
export class ClientConfigController {
  constructor(private readonly config: ConfigService<Env, true>) {}

  @Get()
  get() {
    return {
      login: {
        googleClientId: this.config.get('GOOGLE_WEB_CLIENT_ID', { infer: true }) ?? null,
        googleIosClientId: this.config.get('GOOGLE_IOS_CLIENT_ID', { infer: true }) ?? null,
        apple: this.config.get('APPLE_BUNDLE_ID', { infer: true }) !== undefined,
        phone: this.config.get('PHONE_LOGIN', { infer: true }) === 'on',
      },
      promotions: this.config.get('PAYMENT_PROVIDER', { infer: true }) !== 'off',
      push: this.push(),
    };
  }

  /** Public Firebase client values only; the service account itself never leaves the server. */
  private push() {
    const applicationId = this.config.get('FCM_ANDROID_APP_ID', { infer: true });
    const apiKey = this.config.get('FCM_ANDROID_API_KEY', { infer: true });
    const senderId = this.config.get('FCM_SENDER_ID', { infer: true });
    const account = this.config.get('FCM_SERVICE_ACCOUNT_JSON', { infer: true });
    if (!applicationId || !apiKey || !senderId || !account) return null;
    return { projectId: parseServiceAccount(account).project_id, applicationId, apiKey, senderId };
  }
}
