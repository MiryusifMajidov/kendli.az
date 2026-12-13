import { describe, expect, it } from 'vitest';
import { CreateVillageBody, DistrictIdParam, ReverseQuery, VillagesQuery, foldName, toDistrictList } from './geo.logic.js';

describe('foldName', () => {
  it('strips Azerbaijani letters to ASCII and lowercases', () => {
    expect(foldName('Şəmkir')).toBe('semkir');
    expect(foldName('Ağcabədi')).toBe('agcabedi');
    expect(foldName('Göyçay')).toBe('goycay');
    expect(foldName('Qəbələ')).toBe('qebele');
    expect(foldName('Füzuli')).toBe('fuzuli');
  });

  it('handles dotted and dotless I', () => {
    expect(foldName('İsmayıllı')).toBe('ismayilli');
    expect(foldName('IMIŞLI')).toBe('imisli');
  });

  it('folds Russian ё and lowercases Cyrillic', () => {
    expect(foldName('Гёйчай')).toBe('гейчай');
  });

  it('collapses whitespace and drops punctuation including LIKE wildcards', () => {
    expect(foldName('  Yuxarı   Qışlaq. ')).toBe('yuxari qislaq');
    expect(foldName('a%b_c\\d')).toBe('a b c d');
  });

  it('keeps hyphens and digits', () => {
    expect(foldName('Qaraçala-2')).toBe('qaracala-2');
  });
});

describe('query validation', () => {
  it('defaults lang and folds q', () => {
    expect(VillagesQuery.parse({ q: 'Şəki' })).toEqual({ q: 'seki', lang: 'az' });
    expect(VillagesQuery.parse({})).toEqual({ q: '', lang: 'az' });
  });

  it('rejects unknown lang and overlong q', () => {
    expect(VillagesQuery.safeParse({ lang: 'en' }).success).toBe(false);
    expect(VillagesQuery.safeParse({ q: 'x'.repeat(61) }).success).toBe(false);
  });

  it('coerces and bounds reverse coordinates', () => {
    expect(ReverseQuery.parse({ lat: '40.4', lng: '49.8' })).toEqual({ lat: 40.4, lng: 49.8, lang: 'az' });
    expect(ReverseQuery.safeParse({ lat: '91', lng: '0' }).success).toBe(false);
    expect(ReverseQuery.safeParse({ lat: 'abc', lng: '0' }).success).toBe(false);
    expect(ReverseQuery.safeParse({ lng: '0' }).success).toBe(false);
  });

  it('rejects blank reverse coordinates instead of treating them as 0', () => {
    expect(ReverseQuery.safeParse({ lat: '', lng: '' }).success).toBe(false);
    expect(ReverseQuery.safeParse({ lat: ' ', lng: '49.8' }).success).toBe(false);
  });

  it('normalizes village names and rejects odd characters', () => {
    const parsed = CreateVillageBody.parse({ districtId: 5, nameAz: '  Yuxarı   Qışlaq ', nameRu: 'Верхний  Гышлаг' });
    expect(parsed.nameAz).toBe('Yuxarı Qışlaq');
    expect(parsed.nameRu).toBe('Верхний Гышлаг');
    expect(CreateVillageBody.safeParse({ districtId: 5, nameAz: '<b>Hirkan</b>' }).success).toBe(false);
    expect(CreateVillageBody.safeParse({ districtId: 5, nameAz: 'x'.repeat(81) }).success).toBe(false);
  });

  it('rejects village coordinates outside Azerbaijan, e.g. swapped lat/lng', () => {
    const base = { districtId: 5, nameAz: 'Hirkan' };
    expect(CreateVillageBody.safeParse({ ...base, lat: 48.8, lng: 38.7 }).success).toBe(false);
    expect(CreateVillageBody.safeParse({ ...base, lat: 39.2, lng: 45.4 }).success).toBe(true);
  });

  it('validates district id param', () => {
    expect(DistrictIdParam.parse('12')).toBe(12);
    expect(DistrictIdParam.safeParse('0').success).toBe(false);
    expect(DistrictIdParam.safeParse('1.5').success).toBe(false);
    expect(DistrictIdParam.safeParse('99999').success).toBe(false);
  });

  it('requires lat and lng together when creating a village', () => {
    const base = { districtId: 5, nameAz: 'Hirkan' };
    expect(CreateVillageBody.safeParse(base).success).toBe(true);
    expect(CreateVillageBody.safeParse({ ...base, lat: 38.7, lng: 48.8 }).success).toBe(true);
    expect(CreateVillageBody.safeParse({ ...base, lat: 38.7 }).success).toBe(false);
  });

  it('rejects unknown fields and names that fold to nothing', () => {
    expect(CreateVillageBody.safeParse({ districtId: 5, nameAz: 'Hirkan', extra: 1 }).success).toBe(false);
    expect(CreateVillageBody.safeParse({ districtId: 5, nameAz: '...' }).success).toBe(false);
  });
});

describe('toDistrictList', () => {
  const rows = [
    { id: 3, nameAz: 'Şəki', nameRu: 'Шеки', kind: 'rayon' as const, sort: 100 },
    { id: 2, nameAz: 'Salyan', nameRu: 'Сальяны', kind: 'rayon' as const, sort: 100 },
    { id: 1, nameAz: 'Bakı', nameRu: 'Баку', kind: 'city' as const, sort: 1 },
    { id: 4, nameAz: 'Ağdam', nameRu: 'Агдам', kind: 'rayon' as const, sort: 100 },
  ];

  it('orders by sort then localized name', () => {
    expect(toDistrictList(rows, 'az').map((d) => d.name)).toEqual(['Bakı', 'Ağdam', 'Salyan', 'Şəki']);
  });

  it('returns names in the requested language', () => {
    expect(toDistrictList(rows, 'ru')).toEqual([
      { id: 1, name: 'Баку', kind: 'city' },
      { id: 4, name: 'Агдам', kind: 'rayon' },
      { id: 2, name: 'Сальяны', kind: 'rayon' },
      { id: 3, name: 'Шеки', kind: 'rayon' },
    ]);
  });
});
