export type PushChannel = 'messages' | 'updates';

export interface PushMessage {
  title: string;
  body: string;
  /** FCM data values must be strings. */
  data: Record<string, string>;
  /** Notification channel of the Android app, which users can mute separately. */
  channelId: PushChannel;
  /** A newer push with the same tag replaces the one on screen; the app removes it by this tag too. */
  tag?: string;
}

/** 'invalid_token' means the device is gone for good and the token should be deleted. */
export type PushResult = 'sent' | 'invalid_token';

export abstract class PushSender {
  abstract send(token: string, message: PushMessage): Promise<PushResult>;
}
