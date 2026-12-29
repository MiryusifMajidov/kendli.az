import { createSign } from 'node:crypto';
import { PushSender, type PushMessage, type PushResult } from './push-sender.js';

export interface FcmServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface FcmJwtClaims {
  iss: string;
  scope: string;
  aud: string;
  iat: number;
  exp: number;
}

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
/** Google rejects assertions that live longer than one hour. */
const ASSERTION_TTL_S = 3600;
/** Refresh the access token a minute early so in-flight sends never carry an expired one. */
const TOKEN_REFRESH_MARGIN_MS = 60_000;
/** A hung FCM connection must not keep an event handler (and its push slot) waiting forever. */
const HTTP_TIMEOUT_MS = 10_000;

export function parseServiceAccount(json: string): FcmServiceAccount {
  const raw = JSON.parse(json) as Partial<FcmServiceAccount>;
  if (!raw.project_id || !raw.client_email || !raw.private_key) {
    throw new Error('FCM_SERVICE_ACCOUNT_JSON must contain project_id, client_email and private_key');
  }
  return { project_id: raw.project_id, client_email: raw.client_email, private_key: raw.private_key, token_uri: raw.token_uri };
}

export function buildFcmJwtClaims(account: FcmServiceAccount, nowS: number): FcmJwtClaims {
  return {
    iss: account.client_email,
    scope: FCM_SCOPE,
    aud: account.token_uri ?? DEFAULT_TOKEN_URI,
    iat: nowS,
    exp: nowS + ASSERTION_TTL_S,
  };
}

const b64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

export function signRs256Jwt(claims: FcmJwtClaims, privateKeyPem: string): string {
  const unsigned = `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url(claims)}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(privateKeyPem).toString('base64url');
  return `${unsigned}.${signature}`;
}

interface FcmErrorBody {
  error?: { status?: string; details?: Array<{ errorCode?: string }> };
}

export function isUnregistered(status: number, body: FcmErrorBody): boolean {
  if (status === 404) return true;
  return body.error?.details?.some((d) => d.errorCode === 'UNREGISTERED') ?? false;
}

/** FCM HTTP v1 sender authenticated with a service-account OAuth2 JWT bearer grant. */
export class FcmPushSender extends PushSender {
  private accessToken: { value: string; expiresAt: number } | null = null;
  private pendingToken: Promise<string> | null = null;

  constructor(
    private readonly account: FcmServiceAccount,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    super();
  }

  async send(token: string, message: PushMessage): Promise<PushResult> {
    const accessToken = await this.getAccessToken();
    const res = await this.fetchFn(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(this.account.project_id)}/messages:send`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
        headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token,
            notification: { title: message.title, body: message.body },
            data: message.data,
            android: { priority: 'high', notification: { channel_id: message.channelId, tag: message.tag } },
          },
        }),
      },
    );
    if (res.ok) return 'sent';
    const body = (await res.json().catch(() => ({}))) as FcmErrorBody;
    if (isUnregistered(res.status, body)) return 'invalid_token';
    if (res.status === 401) this.accessToken = null;
    throw new Error(`fcm_send_failed: ${res.status} ${body.error?.status ?? ''}`.trim());
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && this.accessToken.expiresAt > Date.now()) return this.accessToken.value;
    // Concurrent sends share one token request instead of each hitting the OAuth endpoint.
    this.pendingToken ??= this.fetchAccessToken().finally(() => {
      this.pendingToken = null;
    });
    return this.pendingToken;
  }

  private async fetchAccessToken(): Promise<string> {
    const claims = buildFcmJwtClaims(this.account, Math.floor(Date.now() / 1000));
    const assertion = signRs256Jwt(claims, this.account.private_key);
    const res = await this.fetchFn(claims.aud, {
      method: 'POST',
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    });
    if (!res.ok) throw new Error(`fcm_oauth_failed: ${res.status}`);
    const json = (await res.json()) as { access_token: string; expires_in: number };
    this.accessToken = {
      value: json.access_token,
      expiresAt: Date.now() + json.expires_in * 1000 - TOKEN_REFRESH_MARGIN_MS,
    };
    return json.access_token;
  }
}
