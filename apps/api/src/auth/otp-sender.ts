import { Injectable, Logger } from '@nestjs/common';

export type OtpChannel = 'sms' | 'whatsapp';

/** Delivers a login code. Real SMS / WhatsApp providers implement this once contracts are signed. */
export abstract class OtpSender {
  abstract send(channel: OtpChannel, phone: string, code: string): Promise<void>;
}

/** Development only: writes the code to the log. validateEnv refuses it in production. */
@Injectable()
export class ConsoleOtpSender extends OtpSender {
  private readonly log = new Logger('OTP');
  async send(channel: OtpChannel, phone: string, code: string) {
    this.log.warn(`[dev] ${channel} code for ${phone}: ${code}`);
  }
}
