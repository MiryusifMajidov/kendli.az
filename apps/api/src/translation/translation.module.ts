import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { OptionalUserResolver } from './optional-user.js';
import { TranslationController } from './translation.controller.js';
import { TranslationService } from './translation.service.js';
import { createTranslator, TRANSLATOR } from './translator.provider.js';

@Module({
  controllers: [TranslationController],
  providers: [
    TranslationService,
    OptionalUserResolver,
    {
      provide: TRANSLATOR,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createTranslator(
          config.get('TRANSLATE_PROVIDER', { infer: true }),
          config.get('GOOGLE_TRANSLATE_KEY', { infer: true }),
        ),
    },
  ],
  exports: [TranslationService],
})
export class TranslationModule {}
