import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';
import { DB, type Database } from '../database/database.module.js';
import { accountStatus } from './auth.guard.js';

const REFRESH_TTL_S = 90 * 24 * 3600;

export interface AccessClaims {
  sub: string;
}

/** Short-lived JWT access tokens plus rotating opaque refresh tokens kept (hashed) in Redis. */
@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(DB) private readonly db: Database,
  ) {}

  async issue(userId: string) {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.redis.set(`refresh:${this.sha(refreshToken)}`, userId, 'EX', REFRESH_TTL_S);
    return { accessToken: await this.jwt.signAsync({ sub: userId } satisfies AccessClaims), refreshToken, expiresIn: 3600 };
  }

  async rotate(refreshToken: string) {
    const key = `refresh:${this.sha(refreshToken)}`;
    const userId = await this.redis.getdel(key);
    if (!userId) throw new UnauthorizedException({ code: 'refresh_invalid' });
    if ((await accountStatus(this.db, this.redis, userId)) !== 'ok') throw new UnauthorizedException({ code: 'refresh_invalid' });
    return this.issue(userId);
  }

  async revoke(refreshToken: string) {
    await this.redis.del(`refresh:${this.sha(refreshToken)}`);
  }

  private sha(v: string) {
    return createHash('sha256').update(v).digest('hex');
  }
}
