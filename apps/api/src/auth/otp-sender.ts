import { Injectable, Logger } from '@nestjs/common';
import type { Env } from '../config/env.js';

export type OtpChannel = 'sms' | 'whatsapp';

/** Delivers a login code. Real SMS / WhatsApp providers implement this once contracts are signed. */
export abstract class OtpSender {
  abstract send(channel: OtpChannel, phone: string, code: string): Promise<void>;
}

/** Development and staging only: writes the code to the log. */
@Injectable()
export class ConsoleOtpSender extends OtpSender {
  private readonly log = new Logger('OTP');
  async send(channel: OtpChannel, phone: string, code: string) {
    this.log.warn(`[dev] ${channel} code for ${phone}: ${code}`);
  }
}

/**
 * Stops the API at startup instead of accepting code requests nobody would ever receive (and logging the codes).
 * When a real SMS / WhatsApp sender is written, build it here.
 */
export function createOtpSender(env: Pick<Env, 'PHONE_LOGIN' | 'APP_ENV' | 'OTP_SMS_PROVIDER' | 'OTP_WHATSAPP_PROVIDER'>): OtpSender {
  const wantsRealSender = env.APP_ENV === 'production' || env.OTP_SMS_PROVIDER !== 'console' || env.OTP_WHATSAPP_PROVIDER !== 'console';
  if (env.PHONE_LOGIN === 'on' && wantsRealSender) {
    throw new Error(
      `No real login code sender is implemented yet (APP_ENV=${env.APP_ENV}, OTP_SMS_PROVIDER=${env.OTP_SMS_PROVIDER}, OTP_WHATSAPP_PROVIDER=${env.OTP_WHATSAPP_PROVIDER})`,
    );
  }
  return new ConsoleOtpSender();
}
