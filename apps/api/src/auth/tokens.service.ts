import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';
import { DB, type Database } from '../database/database.module.js';
import { accountStatus } from './auth.guard.js';

const REFRESH_TTL_S = 90 * 24 * 3600;
/**
 * A refresh token keeps working this long after its first use. Without it, two requests refreshing at once
 * (two tabs) or a reply lost on a weak connection would sign the user out.
 */
export const REFRESH_GRACE_S = 5 * 60;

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
    const userId = await this.redis.get(key);
    if (!userId) throw new UnauthorizedException({ code: 'refresh_invalid' });
    if ((await accountStatus(this.db, this.redis, userId)) !== 'ok') {
      await this.redis.del(key);
      throw new UnauthorizedException({ code: 'refresh_invalid' });
    }
    // LT only ever shortens the life, so reusing the old token cannot extend its grace period.
    // 0 means the key is gone (signed out meanwhile) or already in its grace period; only the first is an error.
    const shortened = await this.redis.expire(key, REFRESH_GRACE_S, 'LT');
    if (!shortened && !(await this.redis.exists(key))) throw new UnauthorizedException({ code: 'refresh_invalid' });
    return this.issue(userId);
  }

  async revoke(refreshToken: string) {
    await this.redis.del(`refresh:${this.sha(refreshToken)}`);
  }

  private sha(v: string) {
    return createHash('sha256').update(v).digest('hex');
  }
}
