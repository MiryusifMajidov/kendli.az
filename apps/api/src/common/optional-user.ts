import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { AccessClaims } from '../auth/tokens.service.js';

/**
 * For endpoints that work anonymously but personalise for signed-in users. No Bearer token means a guest; a
 * token that fails verification is a 401, so clients refresh it instead of being treated as a guest.
 */
export async function optionalUserId(jwt: JwtService, authorization: string | undefined): Promise<string | undefined> {
  const [scheme, token] = (authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) return undefined;
  try {
    return (await jwt.verifyAsync<AccessClaims>(token)).sub;
  } catch {
    throw new UnauthorizedException({ code: 'token_invalid' });
  }
}
