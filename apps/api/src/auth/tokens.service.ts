import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';
import { DB, type Database } from '../database/database.module.js';
import { accountStatus, endSessions, sessionEpoch } from './auth.guard.js';

const REFRESH_TTL_S = 90 * 24 * 3600;
/**
 * A refresh token keeps working this long after its first use. Without it, two requests refreshing at once
 * (two tabs) or a reply lost on a weak connection would sign the user out.
 */
export const REFRESH_GRACE_S = 5 * 60;

export interface AccessClaims {
  sub: string;
  /** Session epoch the token belongs to (see sessionEpoch); missing means 0. */
  epoch?: number;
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
    return this.issueFor(userId, await sessionEpoch(this.redis, userId));
  }

  /** Epoch 0 is left out, so tokens made before epochs existed and these look the same. */
  private async issueFor(userId: string, epoch: number) {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.redis.set(`refresh:${this.sha(refreshToken)}`, epoch ? `${userId}:${epoch}` : userId, 'EX', REFRESH_TTL_S);
    const claims: AccessClaims = epoch ? { sub: userId, epoch } : { sub: userId };
    return { accessToken: await this.jwt.signAsync(claims), refreshToken, expiresIn: 3600 };
  }

  async rotate(refreshToken: string) {
    const key = `refresh:${this.sha(refreshToken)}`;
    const stored = await this.redis.get(key);
    if (!stored) throw new UnauthorizedException({ code: 'refresh_invalid' });
    const [userId, storedEpoch] = stored.split(':') as [string, string | undefined];
    const epoch = Number(storedEpoch ?? 0);
    if (epoch !== (await sessionEpoch(this.redis, userId)) || (await accountStatus(this.db, this.redis, userId)) !== 'ok') {
      await this.redis.del(key);
      throw new UnauthorizedException({ code: 'refresh_invalid' });
    }
    // LT only ever shortens the life, so reusing the old token cannot extend its grace period.
    // 0 means the key is gone (signed out meanwhile) or already in its grace period; only the first is an error.
    const shortened = await this.redis.expire(key, REFRESH_GRACE_S, 'LT');
    if (!shortened && !(await this.redis.exists(key))) throw new UnauthorizedException({ code: 'refresh_invalid' });
    // The token's own epoch: if everything is signed out at this moment, the new pair is dead too.
    return this.issueFor(userId, epoch);
  }

  async revoke(refreshToken: string) {
    await this.redis.del(`refresh:${this.sha(refreshToken)}`);
  }

  /** Ends every session of the user, access tokens included. */
  async revokeAll(userId: string) {
    await endSessions(this.redis, userId);
  }

  private sha(v: string) {
    return createHash('sha256').update(v).digest('hex');
  }
}
