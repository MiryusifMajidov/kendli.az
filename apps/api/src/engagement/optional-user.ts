import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AccessClaims } from '../auth/tokens.service.js';

/** For endpoints that work anonymously but personalise for signed-in users: a bad token is just ignored. */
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
