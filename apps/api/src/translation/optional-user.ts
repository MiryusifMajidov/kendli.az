import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Redis } from 'ioredis';
import { optionalUserId } from '../common/optional-user.js';
import { REDIS } from '../redis/redis.module.js';

/** For endpoints that work anonymously but personalise for signed-in users. */
@Injectable()
export class OptionalUserResolver {
  constructor(private readonly jwt: JwtService, @Inject(REDIS) private readonly redis: Redis) {}

  userIdFrom(authorization: string | undefined): Promise<string | undefined> {
    return optionalUserId(this.jwt, authorization, this.redis);
  }
}
