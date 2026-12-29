import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { Redis } from 'ioredis';
import { sessionAlive } from '../auth/auth.guard.js';
import type { AccessClaims } from '../auth/tokens.service.js';

/**
 * For endpoints that work anonymously but personalise for signed-in users. No Bearer token means a guest; a
 * token that fails verification, or was issued before the user signed out everywhere (checked when redis is
 * given), is a 401, so clients refresh it instead of being treated as a guest.
 */
export async function optionalUserId(
  jwt: JwtService,
  authorization: string | undefined,
  redis?: Redis,
): Promise<string | undefined> {
  const [scheme, token] = (authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) return undefined;
  let claims: AccessClaims;
  try {
    claims = await jwt.verifyAsync<AccessClaims>(token);
  } catch {
    throw new UnauthorizedException({ code: 'token_invalid' });
  }
  if (redis && !(await sessionAlive(redis, claims))) throw new UnauthorizedException({ code: 'token_invalid' });
  return claims.sub;
}
