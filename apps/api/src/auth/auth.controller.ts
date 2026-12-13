import { BadRequestException, Body, Controller, ForbiddenException, HttpCode, Inject, Ip, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { normalizeAzPhone } from '../common/phone.js';
import { DB, type Database } from '../database/database.module.js';
import { users } from '../database/schema/index.js';
import { OtpService } from './otp.service.js';
import { TokensService } from './tokens.service.js';

const RequestOtp = z.object({ phone: z.string().min(9).max(20), channel: z.enum(['sms', 'whatsapp']) });
const VerifyOtp = z.object({ phone: z.string().min(9).max(20), code: z.string().regex(/^\d{4}$/) });
const Refresh = z.object({ refreshToken: z.string().min(20) });

function phoneOrThrow(raw: string) {
  const phone = normalizeAzPhone(raw);
  if (!phone) throw new BadRequestException({ code: 'phone_invalid' });
  return phone;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly otp: OtpService, private readonly tokens: TokensService, @Inject(DB) private readonly db: Database) {}

  @Post('otp/request')
  @HttpCode(200)
  request(@Body(new ZodValidationPipe(RequestOtp)) body: z.infer<typeof RequestOtp>, @Ip() ip: string) {
    return this.otp.request(phoneOrThrow(body.phone), body.channel, ip);
  }

  @Post('otp/verify')
  @HttpCode(200)
  async verify(@Body(new ZodValidationPipe(VerifyOtp)) body: z.infer<typeof VerifyOtp>) {
    const phone = phoneOrThrow(body.phone);
    await this.otp.verify(phone, body.code);
    const [user] = await this.db
      .insert(users)
      .values({ phone })
      .onConflictDoUpdate({ target: users.phone, set: { deletedAt: sql`null` } })
      .returning({ id: users.id, isNew: sql<boolean>`(xmax = 0)`, blockedAt: users.blockedAt });
    if (user.blockedAt) throw new ForbiddenException({ code: 'account_blocked' });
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
