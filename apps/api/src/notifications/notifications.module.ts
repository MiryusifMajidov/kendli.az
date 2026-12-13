import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsListener } from './notifications.listener.js';
import { NotificationsService } from './notifications.service.js';
import { PushService } from './push.service.js';
import { FcmPushSender, parseServiceAccount } from './push/fcm-push-sender.js';
import { LogPushSender } from './push/log-push-sender.js';
import { PushSender } from './push/push-sender.js';

@Module({
  controllers: [NotificationsController],
  providers: [
    {
      provide: PushSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): PushSender => {
        const json = config.get('FCM_SERVICE_ACCOUNT_JSON', { infer: true });
        if (json) return new FcmPushSender(parseServiceAccount(json));
        new Logger('Push').warn('FCM_SERVICE_ACCOUNT_JSON is not set; pushes are only logged');
        return new LogPushSender();
      },
    },
    PushService,
    NotificationsService,
    NotificationsListener,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
