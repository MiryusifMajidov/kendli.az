import { Body, Controller, Headers, HttpCode, HttpException, HttpStatus, Inject, Ip, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Redis } from 'ioredis';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { REDIS } from '../redis/redis.module.js';
import { OptionalUserResolver } from './optional-user.js';
import { TranslateRequest, type TranslateRequestInput, type TranslateResponse } from './translation.dto.js';
import { rateLimitKey, TRANSLATE_RATE_LIMIT, TRANSLATE_RATE_WINDOW_S } from './translation.logic.js';
import { TranslationService } from './translation.service.js';

@ApiTags('translation')
@Controller('translate')
export class TranslationController {
  constructor(
    private readonly translation: TranslationService,
    private readonly optionalUser: OptionalUserResolver,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Auth is optional; signed-in users are rate-limited per account, anonymous ones per IP. */
  @Post()
  @HttpCode(200)
  @ApiBearerAuth()
  async translate(
    @Headers('authorization') authorization: string | undefined,
    @Ip() ip: string,
    @Body(new ZodValidationPipe(TranslateRequest)) body: TranslateRequestInput,
  ): Promise<TranslateResponse> {
    const userId = await this.optionalUser.userIdFrom(authorization);
    await this.takeSlot(rateLimitKey(userId, ip));
    return this.translation.translate(body);
  }

  private async takeSlot(key: string) {
    const results = await this.redis.multi().incr(key).expire(key, TRANSLATE_RATE_WINDOW_S, 'NX').exec();
    if (Number(results?.[0]?.[1] ?? 0) > TRANSLATE_RATE_LIMIT) {
      throw new HttpException({ code: 'rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
