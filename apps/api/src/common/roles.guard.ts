import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { eq } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { users } from '../database/schema/index.js';

export type Role = 'user' | 'moderator' | 'admin';
export const ROLES_KEY = 'roles';
/** Use together with AuthGuard: @UseGuards(AuthGuard, RolesGuard) @Roles('moderator', 'admin'). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, @Inject(DB) private readonly db: Database) {}

  async canActivate(ctx: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!required?.length) return true;
    const userId = ctx.switchToHttp().getRequest<{ userId?: string }>().userId;
    if (!userId) throw new ForbiddenException({ code: 'forbidden' });
    const [u] = await this.db.select({ role: users.role }).from(users).where(eq(users.id, userId));
    if (!u || !required.includes(u.role)) throw new ForbiddenException({ code: 'forbidden' });
    return true;
  }
}
