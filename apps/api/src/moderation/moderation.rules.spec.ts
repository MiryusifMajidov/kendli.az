import { describe, expect, it } from 'vitest';
import { FlagCodes } from './moderation.constants.js';
import {
  bannedWordFlags, createBannedWordMatcher, decodeCursor, encodeCursor, foldText, groupOtherTexts,
  landPricePerSotQ, normalizeOtherText, priceAnomalyFlags, upheldAction, verificationImageKey,
} from './moderation.rules.js';

describe('normalizeOtherText', () => {
  it('lowercases, trims and collapses whitespace', () => {
    expect(normalizeOtherText('  Qoz   AĞACI \t fidanı ')).toBe('qoz agaci fidani');
  });
  it('folds every Azerbaijani letter', () => {
    expect(normalizeOtherText('Ə ə I ı İ i Ö ö Ü ü Ğ ğ Ş ş Ç ç')).toBe('e e i i i i o o u u g g s s c c');
  });
  it('maps spelling variants to the same key', () => {
    expect(normalizeOtherText('Çəltik')).toBe(normalizeOtherText('celtik'));
  });
  it('leaves Cyrillic lowercased', () => {
    expect(foldText('ПРЕДОПЛАТА Ёлка')).toBe('предоплата елка');
  });
});

describe('banned word matcher', () => {
  const match = createBannedWordMatcher({ scam: ['beh göndər*', 'предоплат*'], offensive: ['əclaf', 'мразь'] });

  it('is case-insensitive and folds Azerbaijani letters', () => {
    expect(match('Zəhmət olmasa BEH GÖNDƏRİN')).toEqual({ scam: ['beh göndər'] });
    expect(match('beh gonderin')).toEqual({ scam: ['beh göndər'] });
  });
  it('matches Cyrillic words with prefix endings', () => {
    expect(match('Только по Предоплате!')).toEqual({ scam: ['предоплат'] });
  });
  it('respects word boundaries in Latin and Cyrillic', () => {
    expect(match('Мразьный')).toEqual({});
    expect(match('əclafca')).toEqual({});
    expect(match('xəbəhgöndər')).toEqual({});
    expect(match('(мразь)')).toEqual({ offensive: ['мразь'] });
  });
  it('allows any whitespace between phrase words', () => {
    expect(match('beh\n  göndərin')).toEqual({ scam: ['beh göndər'] });
  });
  it('returns nothing for clean text', () => {
    expect(match('Satılır 10 sot torpaq, sənədli')).toEqual({});
  });
  it('turns hits into one flag per group', () => {
    expect(bannedWordFlags({ scam: ['a', 'b'], offensive: ['c'] })).toEqual([
      { code: FlagCodes.BannedScam, detail: 'a, b' },
      { code: FlagCodes.BannedOffensive, detail: 'c' },
    ]);
  });
  it('the default list compiles and catches a typical scam', () => {
    expect(createBannedWordMatcher()('Əvvəlcədən ödəniş, karta köçürün').scam).toEqual([
      'əvvəlcədən ödəniş', 'karta köçür',
    ]);
  });
});

describe('price anomaly rules', () => {
  const land = { category: 'land', dealType: 'sale', unit: 'sot', quantity: 10, priceTotalQ: 1_000_000, priceUnitQ: 100_000 };

  it('accepts a normal land price', () => {
    expect(priceAnomalyFlags(land)).toEqual([]);
  });
  it('converts hectares to sot', () => {
    expect(landPricePerSotQ({ ...land, unit: 'ha', priceUnitQ: 50_000 })).toBe(500);
  });
  it('derives per-sot price from the total when the unit price is missing', () => {
    expect(landPricePerSotQ({ ...land, unit: 'ha', priceUnitQ: null, quantity: 2, priceTotalQ: 20_000 })).toBe(100);
  });
  it('flags land under 100 qəpik per sot', () => {
    const flags = priceAnomalyFlags({ ...land, priceUnitQ: 99, priceTotalQ: 990 });
    expect(flags.map((f) => f.code)).toEqual([FlagCodes.LandPriceTooLow]);
  });
  it('allows cheap land rentals but still flags absurdly dear ones', () => {
    const pasture = { ...land, dealType: 'rent', unit: 'ha', quantity: 10, priceTotalQ: 50_000, priceUnitQ: 5_000 };
    expect(priceAnomalyFlags(pasture)).toEqual([]);
    expect(priceAnomalyFlags({ ...pasture, dealType: 'sale' }).map((f) => f.code)).toEqual([FlagCodes.LandPriceTooLow]);
    expect(priceAnomalyFlags({ ...land, dealType: 'rent', priceUnitQ: 10_000_001 }).map((f) => f.code)).toEqual([FlagCodes.LandPriceTooHigh]);
  });
  it('does not flag exactly 100 qəpik per sot', () => {
    expect(priceAnomalyFlags({ ...land, priceUnitQ: 100, priceTotalQ: 1000 })).toEqual([]);
  });
  it('flags land above 10,000,000 qəpik per sot and huge totals', () => {
    const flags = priceAnomalyFlags({ ...land, priceUnitQ: 10_000_001, priceTotalQ: 100_000_010 });
    expect(flags.map((f) => f.code)).toEqual([FlagCodes.LandPriceTooHigh]);
    const huge = priceAnomalyFlags({ ...land, quantity: 200, priceUnitQ: 10_000_001, priceTotalQ: 2_000_000_200 });
    expect(huge.map((f) => f.code)).toEqual([FlagCodes.LandPriceTooHigh, FlagCodes.TotalPriceTooHigh]);
  });
  it('applies the total limit to every category but per-sot limits only to land', () => {
    const tractor = { category: 'machinery', dealType: 'sale', unit: 'eded', quantity: 1, priceTotalQ: 1_000_000_001, priceUnitQ: 1 };
    expect(priceAnomalyFlags(tractor).map((f) => f.code)).toEqual([FlagCodes.TotalPriceTooHigh]);
    expect(priceAnomalyFlags({ ...tractor, priceTotalQ: 1_000_000_000 })).toEqual([]);
  });
});

describe('groupOtherTexts', () => {
  it('groups by normalized text, largest first, with samples', () => {
    const groups = groupOtherTexts([
      { id: '1', otherText: 'Çəltik' },
      { id: '2', otherText: 'celtik ' },
      { id: '3', otherText: 'Kivi' },
      { id: '4', otherText: 'ÇƏLTİK' },
      { id: '5', otherText: 'Çəltik' },
      { id: '6', otherText: '   ' },
    ]);
    expect(groups).toEqual([
      { normalizedText: 'celtik', count: 4, sampleTexts: ['Çəltik', 'celtik', 'ÇƏLTİK'], sampleListingIds: ['1', '2', '4', '5'] },
      { normalizedText: 'kivi', count: 1, sampleTexts: ['Kivi'], sampleListingIds: ['3'] },
    ]);
  });
  it('caps samples', () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ id: String(i), otherText: `ərik${' '.repeat(i)}` }));
    const [g] = groupOtherTexts(rows, 3);
    expect(g.count).toBe(8);
    expect(g.sampleListingIds).toHaveLength(3);
  });
});

describe('upheldAction', () => {
  it('maps every target type to its sanction', () => {
    expect(upheldAction('listing')).toBe('reject_listing');
    expect(upheldAction('comment')).toBe('delete_comment');
    expect(upheldAction('user')).toBe('block_user');
    expect(upheldAction('message')).toBe('none');
  });
});

describe('cursor', () => {
  it('round-trips and rejects garbage', () => {
    const c = { t: '2026-01-02T03:04:05.000Z', id: '7d3c8f8e-1f0a-4b7e-9a51-0c6a3d6f2b11' };
    expect(decodeCursor(encodeCursor(c))).toEqual(c);
    expect(decodeCursor('not-a-cursor')).toBeNull();
    expect(decodeCursor(Buffer.from('{"t":"x","id":"y"}').toString('base64url'))).toBeNull();
  });
  it('keeps the microseconds Postgres stores, so rows in the same millisecond are not skipped', () => {
    const c = { t: '2026-01-02T03:04:05.123456Z', id: '7d3c8f8e-1f0a-4b7e-9a51-0c6a3d6f2b11' };
    expect(decodeCursor(encodeCursor(c))?.t).toBe('2026-01-02T03:04:05.123456Z');
  });
});

describe('verificationImageKey', () => {
  const row = { frontKey: 'private/verification/u/r-front.webp', selfieKey: 'private/verification/u/r-selfie.webp' };
  it('picks the requested side', () => {
    expect(verificationImageKey(row, 'front')).toBe(row.frontKey);
    expect(verificationImageKey(row, 'selfie')).toBe(row.selfieKey);
  });
  it('refuses keys outside private/', () => {
    expect(verificationImageKey({ ...row, frontKey: 'listings/x.webp' }, 'front')).toBeNull();
  });
});
