export interface PushMessage {
  title: string;
  body: string;
  /** FCM data values must be strings. */
  data: Record<string, string>;
}

/** 'invalid_token' means the device is gone for good and the token should be deleted. */
export type PushResult = 'sent' | 'invalid_token';

export abstract class PushSender {
  abstract send(token: string, message: PushMessage): Promise<PushResult>;
}
