import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDistrictIndex, parseQuery, type DistrictName } from './query-parser.js';

/** The real district seed, read from the migration so the parser is tested against production names. */
function seededDistricts(): DistrictName[] {
  const sqlText = readFileSync(new URL('../../drizzle/0003_search_and_geo_sql.sql', import.meta.url), 'utf8');
  const rows = [...sqlText.matchAll(/\((\d+), '[^']*', '([^']*)', '([^']*)', '(city|rayon)'/g)];
  return rows.map((m) => ({ id: Number(m[1]), nameAz: m[2]!, nameRu: m[3]!, kind: m[4] as 'city' | 'rayon' }));
}

const districts = seededDistricts();
const index = buildDistrictIndex(districts);
const id = (nameAz: string) => districts.find((d) => d.nameAz === nameAz)!.id;
const parse = (q: string) => parseQuery(q, index);

describe('parseQuery', () => {
  it('reads the seed', () => {
    expect(districts.length).toBeGreaterThanOrEqual(78);
  });

  it('understands the full rural example', () => {
    expect(parse('Şəkidə 10 sot torpaq 20 minə qədər')).toEqual({
      parsed: { districtId: id('Şəki'), category: 'land', areaSot: 10, priceMaxQ: 2_000_000 },
      text: '',
    });
  });

  it.each([
    ['Şəkidə', 'Şəki'],
    ['Şəkiyə', 'Şəki'],
    ['seki', 'Şəki'],
    ['Quba rayonunda', 'Quba'],
    ['Qubada', 'Quba'],
    ['в Губе', 'Quba'],
    ['Губа', 'Quba'],
    ['Qubadlıda', 'Qubadlı'],
    ['Bakıda', 'Bakı'],
    ['Баку', 'Bakı'],
    ['Gəncədə', 'Gəncə'],
    ['Bərdə', 'Bərdə'],
    ['Lənkəranda', 'Lənkəran'],
    ['Qəbələdən', 'Qəbələ'],
    ['в Шеки', 'Şəki'],
    ['Шамкир', 'Şəmkir'],
  ])('district: %s → %s', (q, nameAz) => {
    const { parsed, text } = parse(q);
    expect(parsed.districtId).toBe(id(nameAz));
    expect(text).toBe('');
  });

  it('prefers the city when "şəhəri" follows a shared name', () => {
    expect(parse('Şəki şəhəri').parsed.districtId).toBe(id('Şəki şəhəri'));
  });

  it('does not take a plain word for a longer district name', () => {
    expect(parse('qaz satılır').parsed.districtId).toBeUndefined();
    expect(parse('alma').parsed.districtId).toBeUndefined();
    for (const q of ['гуси', 'гуся', 'qazı', 'газы']) expect(parse(q)).toEqual({ parsed: {}, text: q });
  });

  it.each([
    ['20 min', 2_000_000],
    ['20 minə qədər', 2_000_000],
    ['20min', 2_000_000],
    ['20000 manat', 2_000_000],
    ['20 000 ₼', 2_000_000],
    ['20.000 azn', 2_000_000],
    ['до 15000', 1_500_000],
    ['15 тыс', 1_500_000],
    ['15000 манат', 1_500_000],
    ['5000-ə qədər', 500_000],
    ['1.5 mln', 150_000_000],
    ['2500 ₼', 250_000],
  ])('price cap: %s → %i qəpik', (q, priceMaxQ) => {
    const { parsed, text } = parse(q);
    expect(parsed.priceMaxQ).toBe(priceMaxQ);
    expect(text).toBe('');
  });

  it.each([
    ['10 sot', 10],
    ['10 sotluq', 10],
    ['2 hektar', 200],
    ['1,5 ha', 150],
    ['15 соток', 15],
    ['3 гектара', 300],
    ['12sot', 12],
  ])('area: %s → %i sot (land)', (q, areaSot) => {
    const { parsed } = parse(q);
    expect(parsed.areaSot).toBe(areaSot);
    expect(parsed.category).toBe('land');
  });

  it.each([
    ['torpaq', 'land'],
    ['torpağı', 'land'],
    ['земля', 'land'],
    ['участок', 'land'],
    ['texnika', 'machinery'],
    ['техника', 'machinery'],
    ['heyvan', 'market'],
    ['xidmət', 'service'],
    ['услуги', 'service'],
  ])('generic category word: %s → %s', (q, category) => {
    const { parsed, text } = parse(q);
    expect(parsed.category).toBe(category);
    expect(text).toBe('');
  });

  it('keeps specific words as search text', () => {
    expect(parse('traktor Quba 15 min')).toEqual({
      parsed: { districtId: id('Quba'), priceMaxQ: 1_500_000 },
      text: 'traktor',
    });
    expect(parse('трактор МТЗ в Губе до 15000 манат')).toEqual({
      parsed: { districtId: id('Quba'), priceMaxQ: 1_500_000 },
      text: 'трактор МТЗ',
    });
  });

  it('leaves bare numbers that are not prices or areas in the text', () => {
    expect(parse('MTZ 82')).toEqual({ parsed: {}, text: 'MTZ 82' });
    expect(parse('600 ağac')).toEqual({ parsed: {}, text: '600 ağac' });
  });

  it('ignores absurd amounts', () => {
    expect(parse('99999999 manat').parsed.priceMaxQ).toBeUndefined();
  });

  it('returns nothing for empty text', () => {
    expect(parse('')).toEqual({ parsed: {}, text: '' });
  });
});
