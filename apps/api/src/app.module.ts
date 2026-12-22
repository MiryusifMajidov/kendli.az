import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { RedisModule } from './redis/redis.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ListingsModule } from './listings/listings.module.js';
import { HealthController } from './health/health.controller.js';
import { ClientConfigController } from './client-config/client-config.controller.js';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { MediaModule } from './media/media.module.js';
import { EngagementModule } from './engagement/engagement.module.js';
import { UsersModule } from './users/users.module.js';
import { ChatModule } from './chat/chat.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { PromotionsModule } from './promotions/promotions.module.js';
import { SearchModule } from './search/search.module.js';
import { TranslationModule } from './translation/translation.module.js';
import { GeoModule } from './geo/geo.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv, cache: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    DatabaseModule,
    RedisModule,
    AuthModule,
    // SearchModule first: its GET /listings/map must win over ListingsModule GET /listings/:id.
    SearchModule,
    ListingsModule,
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    MediaModule,
    EngagementModule,
    UsersModule,
    ChatModule,
    NotificationsModule,
    ModerationModule,
    PromotionsModule,
    TranslationModule,
    GeoModule,
  ],
  controllers: [HealthController, ClientConfigController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
