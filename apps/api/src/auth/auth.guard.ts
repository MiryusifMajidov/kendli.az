import {
  CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException, createParamDecorator,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import type { Request } from 'express';
import type { Redis } from 'ioredis';
import { DB, type Database } from '../database/database.module.js';
import { users } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import type { AccessClaims } from './tokens.service.js';

const STATUS_TTL_S = 60;

/** Account state cached briefly so every request does not hit Postgres. */
export async function accountStatus(db: Database, redis: Redis, userId: string): Promise<'ok' | 'blocked' | 'gone'> {
  const key = `auth:status:${userId}`;
  const cached = await redis.get(key);
  if (cached === 'ok' || cached === 'blocked' || cached === 'gone') return cached;
  const [u] = await db.select({ blockedAt: users.blockedAt, deletedAt: users.deletedAt }).from(users).where(eq(users.id, userId));
  const status = !u || u.deletedAt ? 'gone' : u.blockedAt ? 'blocked' : 'ok';
  await redis.set(key, status, 'EX', STATUS_TTL_S);
  return status;
}

/** Call after changing whether an account is usable, so the guard sees it immediately. */
export async function forgetAccountStatus(redis: Redis, userId: string) {
  await redis.del(`auth:status:${userId}`);
}

/**
 * Number of times the user signed out everywhere. Tokens carry the value they were issued with and stop working
 * once it moves on. The key never expires.
 */
export async function sessionEpoch(redis: Redis, userId: string): Promise<number> {
  return Number((await redis.get(`auth:epoch:${userId}`)) ?? 0);
}

export async function endSessions(redis: Redis, userId: string) {
  await redis.incr(`auth:epoch:${userId}`);
}

/** Whether a verified access token still belongs to a live session. */
export async function sessionAlive(redis: Redis, claims: AccessClaims): Promise<boolean> {
  return (claims.epoch ?? 0) === (await sessionEpoch(redis, claims.sub));
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Request & { userId?: string }>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException({ code: 'auth_required' });
    let claims: AccessClaims;
    try {
      claims = await this.jwt.verifyAsync<AccessClaims>(token);
    } catch {
      throw new UnauthorizedException({ code: 'token_invalid' });
    }
    const [status, alive] = await Promise.all([accountStatus(this.db, this.redis, claims.sub), sessionAlive(this.redis, claims)]);
    if (status === 'gone') throw new UnauthorizedException({ code: 'account_deleted' });
    if (status === 'blocked') throw new ForbiddenException({ code: 'account_blocked' });
    if (!alive) throw new UnauthorizedException({ code: 'token_invalid' });
    req.userId = claims.sub;
    return true;
  }
}

export const CurrentUserId = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest<{ userId: string }>().userId;
});
