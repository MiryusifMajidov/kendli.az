import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { AppleTokensService } from './apple-tokens.service.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { IdentitiesService } from './identities.service.js';
import { createOtpSender, OtpSender } from './otp-sender.js';
import { OtpService } from './otp.service.js';
import { TokensService } from './tokens.service.js';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: { expiresIn: '1h', issuer: 'sifte.az' },
        verifyOptions: { issuer: 'sifte.az' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    OtpService,
    AppleTokensService,
    IdentitiesService,
    TokensService,
    AuthGuard,
    {
      provide: OtpSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        createOtpSender({
          PHONE_LOGIN: config.get('PHONE_LOGIN', { infer: true }),
          APP_ENV: config.get('APP_ENV', { infer: true }),
          OTP_SMS_PROVIDER: config.get('OTP_SMS_PROVIDER', { infer: true }),
          OTP_WHATSAPP_PROVIDER: config.get('OTP_WHATSAPP_PROVIDER', { infer: true }),
        }),
    },
  ],
  exports: [AppleTokensService, AuthGuard, JwtModule],
})
export class AuthModule {}
