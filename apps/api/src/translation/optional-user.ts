import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AccessClaims } from '../auth/tokens.service.js';

/** Reads the caller's id from a Bearer token if present; a missing or bad token means anonymous. */
@Injectable()
export class OptionalUserResolver {
  constructor(private readonly jwt: JwtService) {}

  async userIdFrom(authorization: string | undefined): Promise<string | undefined> {
    const [scheme, token] = (authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) return undefined;
    try {
      return (await this.jwt.verifyAsync<AccessClaims>(token)).sub;
    } catch {
      return undefined;
    }
  }
}
