import { BadRequestException, Body, Controller, ForbiddenException, HttpCode, Inject, Ip, NotFoundException, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { normalizeAzPhone } from '../common/phone.js';
import type { Env } from '../config/env.js';
import { DB, type Database } from '../database/database.module.js';
import { users } from '../database/schema/index.js';
import { REDIS } from '../redis/redis.module.js';
import type { Redis } from 'ioredis';
import { forgetAccountStatus } from './auth.guard.js';
import { verifyGoogleToken } from './google-token.js';
import { IdentitiesService } from './identities.service.js';
import { OtpService } from './otp.service.js';
import { TokensService } from './tokens.service.js';

const RequestOtp = z.object({ phone: z.string().min(9).max(20), channel: z.enum(['sms', 'whatsapp']) });
const VerifyOtp = z.object({ phone: z.string().min(9).max(20), code: z.string().regex(/^\d{4}$/) });
const GoogleLogin = z.object({ idToken: z.string().min(20).max(4096) });
const Refresh = z.object({ refreshToken: z.string().min(20) });

function phoneOrThrow(raw: string) {
  const phone = normalizeAzPhone(raw);
  if (!phone) throw new BadRequestException({ code: 'phone_invalid' });
  return phone;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly otp: OtpService,
    private readonly tokens: TokensService,
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly identities: IdentitiesService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** `suggestedName` is the Google name: new users see it in the name step and may change it before it is public. */
  @Post('google')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async google(@Body(new ZodValidationPipe(GoogleLogin)) body: z.infer<typeof GoogleLogin>) {
    const clientId = this.config.get('GOOGLE_WEB_CLIENT_ID', { infer: true });
    if (!clientId) throw new NotFoundException({ code: 'google_login_disabled' });
    const account = await verifyGoogleToken(body.idToken, clientId);
    const { userId, isNewUser } = await this.identities.signIn('google', account);
    return { ...(await this.tokens.issue(userId)), isNewUser, suggestedName: isNewUser ? account.name : null };
  }

  private requirePhoneLogin() {
    if (this.config.get('PHONE_LOGIN', { infer: true }) !== 'on') throw new NotFoundException({ code: 'phone_login_disabled' });
  }

  @Post('otp/request')
  @HttpCode(200)
  request(@Body(new ZodValidationPipe(RequestOtp)) body: z.infer<typeof RequestOtp>, @Ip() ip: string) {
    this.requirePhoneLogin();
    return this.otp.request(phoneOrThrow(body.phone), body.channel, ip);
  }

  @Post('otp/verify')
  @HttpCode(200)
  async verify(@Body(new ZodValidationPipe(VerifyOtp)) body: z.infer<typeof VerifyOtp>) {
    this.requirePhoneLogin();
    const phone = phoneOrThrow(body.phone);
    await this.otp.verify(phone, body.code);
    const [user] = await this.db
      .insert(users)
      .values({ phone })
      .onConflictDoUpdate({ target: users.phone, set: { deletedAt: sql`null` } })
      .returning({ id: users.id, isNew: sql<boolean>`(xmax = 0)`, blockedAt: users.blockedAt });
    if (user.blockedAt) throw new ForbiddenException({ code: 'account_blocked' });
    // Signing in revives a deleted account; a cached 'gone' would reject the new tokens for up to a minute.
    await forgetAccountStatus(this.redis, user.id);
    return { ...(await this.tokens.issue(user.id)), isNewUser: user.isNew };
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body(new ZodValidationPipe(Refresh)) body: z.infer<typeof Refresh>) {
    return this.tokens.rotate(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Body(new ZodValidationPipe(Refresh)) body: z.infer<typeof Refresh>) {
    await this.tokens.revoke(body.refreshToken);
  }
}
