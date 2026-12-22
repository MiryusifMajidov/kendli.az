import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { Env } from '../config/env.js';
import { fakeDb } from '../testing/fake-db.js';
import { DisabledPaymentProvider } from './payment-provider.js';
import type { PromotionActivationService } from './promotion-activation.service.js';
import { PromotionsService } from './promotions.service.js';

describe('PromotionsService with promotions off', () => {
  it('sells nothing and writes nothing', async () => {
    const fake = fakeDb([]);
    const s = new PromotionsService(fake.db, new DisabledPaymentProvider(), {} as PromotionActivationService, {} as ConfigService<Env, true>);
    expect(s.prices()).toEqual([]);
    await expect(s.purchase('u', 'l', 'bump')).rejects.toMatchObject({ response: { code: 'promotions_disabled' } });
    await expect(s.handleWebhook(Buffer.from('{}'), 'x')).rejects.toMatchObject({ status: 404 });
    expect(fake.calls).toHaveLength(0);
  });
});
