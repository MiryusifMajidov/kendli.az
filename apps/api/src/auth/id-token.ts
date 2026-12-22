import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface ProviderAccount {
  subject: string;
  email: string | null;
  name: string | null;
}

const ISSUERS = {
  google: ['https://accounts.google.com', 'accounts.google.com'],
  apple: ['https://appleid.apple.com'],
};
const KEYS = {
  google: createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')),
  apple: createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys')),
};

/**
 * Checks an ID token from Google (web button, Android Credential Manager, iOS sign-in window) or Apple (iOS).
 * `audience`: the client ids of our own apps; a token made for any other app is refused.
 */
export async function verifyIdToken(
  provider: 'google' | 'apple',
  idToken: string,
  audience: string[],
  keys: JWTVerifyGetKey = KEYS[provider],
): Promise<ProviderAccount> {
  try {
    const { payload } = await jwtVerify(idToken, keys, {
      algorithms: ['RS256'],
      issuer: ISSUERS[provider],
      audience,
      requiredClaims: ['sub', 'exp'],
      clockTolerance: 10,
    });
    const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    // Apple sends the flag as a string in some tokens.
    const verified = payload.email_verified === true || payload.email_verified === 'true';
    return { subject: payload.sub!, email: verified ? text(payload.email, 320) : null, name: text(payload.name, 80) };
  } catch (e) {
    // The key server could not be reached or answered nonsense: the token may well be fine.
    if (!(e instanceof errors.JOSEError) || e instanceof errors.JWKSTimeout || e.code === 'ERR_JOSE_GENERIC') {
      throw new ServiceUnavailableException({ code: `${provider}_unavailable` });
    }
    throw new UnauthorizedException({ code: `${provider}_token_invalid` });
  }
}
