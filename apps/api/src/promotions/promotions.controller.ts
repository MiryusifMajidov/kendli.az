import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  NotImplementedException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  CreatePromotion,
  IapVerify,
  PaymentHistoryQuery,
  type CreatePromotionInput,
  type IapVerifyInput,
  type PaymentHistoryQueryInput,
} from './promotions.dto.js';
import { priceList } from './promotions.rules.js';
import { PromotionsService } from './promotions.service.js';

@ApiTags('promotions')
@Controller()
export class PromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Get('promotions/prices')
  prices() {
    return priceList();
  }

  @Post('listings/:id/promotions')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  purchase(
    @CurrentUserId() userId: string,
    @Param('id', new ParseUUIDPipe()) listingId: string,
    @Body(new ZodValidationPipe(CreatePromotion)) body: CreatePromotionInput,
  ) {
    return this.promotions.purchase(userId, listingId, body.type);
  }

  @Get('me/payments')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  history(
    @CurrentUserId() userId: string,
    @Query(new ZodValidationPipe(PaymentHistoryQuery)) q: PaymentHistoryQueryInput,
  ) {
    return this.promotions.history(userId, q);
  }
}

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Post('test/:id/confirm')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  confirmTest(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) paymentId: string) {
    return this.promotions.confirmTestPayment(userId, paymentId);
  }

  /** Called by the payment provider; authenticated by the HMAC signature, not a user token. */
  @Post('webhook')
  @HttpCode(200)
  webhook(@Req() req: RawBodyRequest<Request>, @Headers('x-kendli-signature') signature: string | undefined) {
    return this.promotions.handleWebhook(req.rawBody, signature);
  }

  @Post('iap/verify')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  iapVerify(@Body(new ZodValidationPipe(IapVerify)) _body: IapVerifyInput): never {
    // App Store / Google Play receipt verification is not wired up yet.
    throw new NotImplementedException({ code: 'iap_not_configured' });
  }
}
