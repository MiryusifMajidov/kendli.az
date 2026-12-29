import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { optionalUserId } from '../common/optional-user.js';

/** For endpoints that work anonymously but personalise for signed-in users. */
@Injectable()
export class OptionalUserResolver {
  constructor(private readonly jwt: JwtService) {}

  userIdFrom(authorization: string | undefined): Promise<string | undefined> {
    return optionalUserId(this.jwt, authorization);
  }
}
