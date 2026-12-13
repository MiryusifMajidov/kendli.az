import { bakuDay, marketingCapKey, secondsUntilBakuMidnight } from './push-cap.js';

const USER = '7d1e7d0c-2f3a-4c55-9a1b-0d2b3c4d5e6f';

describe('marketing push cap key', () => {
  it('uses the Baku calendar day, which starts at 20:00 UTC', () => {
    expect(bakuDay(new Date('2026-03-10T19:59:59Z'))).toBe('2026-03-10');
    expect(bakuDay(new Date('2026-03-10T20:00:00Z'))).toBe('2026-03-11');
  });

  it('is per user and per Baku day', () => {
    expect(marketingCapKey(USER, new Date('2026-03-10T10:00:00Z'))).toBe(`push:marketing:${USER}:2026-03-10`);
    expect(marketingCapKey(USER, new Date('2026-03-10T21:00:00Z'))).toBe(`push:marketing:${USER}:2026-03-11`);
  });

  it('expires shortly after the next Baku midnight', () => {
    // 23:00 in Baku → one hour left, plus the one-minute margin.
    expect(secondsUntilBakuMidnight(new Date('2026-03-10T19:00:00Z'))).toBe(3600 + 60);
    // Exactly midnight in Baku → a full day.
    expect(secondsUntilBakuMidnight(new Date('2026-03-10T20:00:00Z'))).toBe(86_400 + 60);
  });
});
