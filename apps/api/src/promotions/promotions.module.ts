import { Module } from '@nestjs/common';
import { paymentProviderFactory } from './payment-provider.js';
import { PromotionActivationService } from './promotion-activation.service.js';
import { PaymentsController, PromotionsController } from './promotions.controller.js';
import { PromotionsJobs } from './promotions.jobs.js';
import { PromotionsService } from './promotions.service.js';

@Module({
  controllers: [PromotionsController, PaymentsController],
  providers: [paymentProviderFactory, PromotionActivationService, PromotionsService, PromotionsJobs],
  exports: [PromotionsService, PromotionActivationService],
})
export class PromotionsModule {}
