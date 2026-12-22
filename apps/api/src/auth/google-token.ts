import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface GoogleAccount {
  subject: string;
  email: string | null;
  name: string | null;
}

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

/** Checks an ID token from the Google sign-in button (web) or Credential Manager (Android). */
export async function verifyGoogleToken(idToken: string, clientId: string, keys: JWTVerifyGetKey = googleKeys): Promise<GoogleAccount> {
  try {
    const { payload } = await jwtVerify(idToken, keys, {
      algorithms: ['RS256'],
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId,
      requiredClaims: ['sub', 'exp'],
      clockTolerance: 10,
    });
    const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    return {
      subject: payload.sub!,
      email: payload.email_verified === true ? text(payload.email, 320) : null,
      name: text(payload.name, 80),
    };
  } catch (e) {
    // Google's key server could not be reached or answered nonsense: the token may well be fine.
    if (!(e instanceof errors.JOSEError) || e instanceof errors.JWKSTimeout || e.code === 'ERR_JOSE_GENERIC') {
      throw new ServiceUnavailableException({ code: 'google_unavailable' });
    }
    throw new UnauthorizedException({ code: 'google_token_invalid' });
  }
}
