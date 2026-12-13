import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { ConsoleOtpSender, OtpSender } from './otp-sender.js';
import { OtpService } from './otp.service.js';
import { TokensService } from './tokens.service.js';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: { expiresIn: '1h', issuer: 'kendli.az' },
        verifyOptions: { issuer: 'kendli.az' },
      }),
    }),
  ],
  controllers: [AuthController],
  // Real SMS / WhatsApp senders replace ConsoleOtpSender once provider contracts exist.
  providers: [OtpService, TokensService, AuthGuard, { provide: OtpSender, useClass: ConsoleOtpSender }],
  exports: [AuthGuard, JwtModule],
})
export class AuthModule {}
