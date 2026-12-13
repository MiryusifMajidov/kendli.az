import { Logger } from '@nestjs/common';
import { PushSender, type PushMessage, type PushResult } from './push-sender.js';

/** Used when FCM_SERVICE_ACCOUNT_JSON is not configured (local development, staging without Firebase). */
export class LogPushSender extends PushSender {
  private readonly logger = new Logger('Push');

  async send(token: string, message: PushMessage): Promise<PushResult> {
    this.logger.log(`push to …${token.slice(-8)}: ${message.title} — ${message.body}`);
    return 'sent';
  }
}
