import { HttpException, HttpStatus, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Redis } from 'ioredis';
import { REDIS } from '../redis/redis.module.js';
import type { Env } from '../config/env.js';
import { OtpSender, type OtpChannel } from './otp-sender.js';

const CODE_TTL_S = 300;
const RESEND_COOLDOWN_S = 60;
const MAX_ATTEMPTS = 3;
const PHONE_LIMIT_PER_HOUR = 5;
const IP_LIMIT_PER_HOUR = 20;

@Injectable()
export class OtpService {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly sender: OtpSender,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async request(phone: string, channel: OtpChannel, ip: string) {
    if (await this.redis.exists(`otp:cooldown:${phone}`)) {
      throw new HttpException({ code: 'otp_cooldown', retryAfter: await this.redis.ttl(`otp:cooldown:${phone}`) }, HttpStatus.TOO_MANY_REQUESTS);
    }
    await this.bump(`otp:rate:phone:${phone}`, PHONE_LIMIT_PER_HOUR);
    await this.bump(`otp:rate:ip:${ip}`, IP_LIMIT_PER_HOUR);

    const fixed = this.config.get('OTP_FIXED_CODE', { infer: true });
    const code = fixed ?? String(randomInt(0, 10_000)).padStart(4, '0');
    await this.redis
      .multi()
      .hset(`otp:${phone}`, { hash: this.hash(phone, code), attempts: 0 })
      .expire(`otp:${phone}`, CODE_TTL_S)
      .set(`otp:cooldown:${phone}`, '1', 'EX', RESEND_COOLDOWN_S)
      .exec();
    // With a fixed test code nothing is delivered: testers already know it.
    if (!fixed) await this.sender.send(channel, phone, code);
    return { expiresIn: CODE_TTL_S, resendIn: RESEND_COOLDOWN_S };
  }

  /** Throws unless the code matches; the code is single-use. */
  async verify(phone: string, code: string): Promise<void> {
    const key = `otp:${phone}`;
    const stored = await this.redis.hgetall(key);
    if (!stored.hash) throw new UnauthorizedException({ code: 'otp_expired' });
    const attempts = await this.redis.hincrby(key, 'attempts', 1);
    if (attempts > MAX_ATTEMPTS) {
      await this.redis.del(key);
      throw new UnauthorizedException({ code: 'otp_too_many_attempts' });
    }
    const a = Buffer.from(stored.hash, 'hex');
    const b = Buffer.from(this.hash(phone, code), 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException({ code: 'otp_invalid', attemptsLeft: MAX_ATTEMPTS - attempts });
    }
    await this.redis.del(key);
  }

  private hash(phone: string, code: string) {
    return createHmac('sha256', this.config.get('JWT_SECRET', { infer: true })).update(`${phone}:${code}`).digest('hex');
  }

  private async bump(key: string, limit: number) {
    const n = await this.redis.incr(key);
    if (n === 1) await this.redis.expire(key, 3600);
    if (n > limit) throw new HttpException({ code: 'otp_rate_limited' }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
