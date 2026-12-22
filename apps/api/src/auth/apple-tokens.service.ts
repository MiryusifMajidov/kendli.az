import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { importPKCS8, SignJWT } from 'jose';
import type { Env } from '../config/env.js';

const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 10_000;

/**
 * App Store rule 5.1.1(v): deleting an account must also revoke its Sign in with Apple token. The app sends a
 * one-time code at sign-in; we swap it for a refresh token, whose only use here is being revoked later.
 * Nothing in this class may break sign-in or deletion: every failure is logged and swallowed.
 */
@Injectable()
export class AppleTokensService {
  private readonly logger = new Logger(AppleTokensService.name);

  constructor(private readonly config: ConfigService<Env, true>) {}

  /** The refresh token for a sign-in code, or null when Apple refuses it or the key is not configured. */
  async exchange(code: string): Promise<string | null> {
    const res = await this.post('/auth/token', { code, grant_type: 'authorization_code' });
    if (!res) return null;
    const body = (await res.json().catch(() => null)) as { refresh_token?: unknown } | null;
    return typeof body?.refresh_token === 'string' ? body.refresh_token : null;
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.post('/auth/revoke', { token: refreshToken, token_type_hint: 'refresh_token' });
  }

  private async post(path: string, params: Record<string, string>): Promise<Response | null> {
    const bundleId = this.config.get('APPLE_BUNDLE_ID', { infer: true });
    const teamId = this.config.get('APPLE_TEAM_ID', { infer: true });
    const keyId = this.config.get('APPLE_KEY_ID', { infer: true });
    const privateKey = this.config.get('APPLE_PRIVATE_KEY', { infer: true });
    if (!bundleId || !teamId || !keyId || !privateKey) return null;
    try {
      // The .p8 file is kept on one line in .env, with \n for its line breaks.
      const key = await importPKCS8(privateKey.replace(/\\n/g, '\n'), 'ES256');
      const secret = await new SignJWT({})
        .setProtectedHeader({ alg: 'ES256', kid: keyId })
        .setIssuer(teamId).setSubject(bundleId).setAudience(APPLE)
        .setIssuedAt().setExpirationTime('5m')
        .sign(key);
      const res = await fetch(APPLE + path, {
        method: 'POST',
        body: new URLSearchParams({ client_id: bundleId, client_secret: secret, ...params }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return res;
      this.logger.error(`Apple answered ${res.status} to ${path}`);
    } catch (e) {
      this.logger.error(`Apple ${path} failed: ${(e as Error).message}`);
    }
    return null;
  }
}
