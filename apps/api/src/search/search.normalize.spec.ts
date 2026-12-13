import { describe, expect, it } from 'vitest';
import {
  normalizeQuery, normalizeText, stemWord, tokenize, transliterate, trigramSimilarity,
} from './search.normalize.js';

describe('normalizeText (TS twin of SQL az_search)', () => {
  it.each([
    ['ƏKİN SAHƏSİ', 'ekin sahesi'],
    ['Kartoşka', 'kartoska'],
    ['Şəki, Göyçay, Ağdaş', 'seki, goycay, agdas'],
    ['Işıq Üzüm Çay', 'isiq uzum cay'],
    ['Café', 'cafe'],
  ])('folds Azerbaijani letters and accents: %s', (input, out) => {
    expect(normalizeText(input)).toBe(out);
  });

  it.each([
    ['Трактор', 'traktor'],
    ['картошка', 'kartoska'],
    ['КАРТОФЕЛЬ', 'kartofel'],
    ['помидор', 'pomidor'],
    ['Щётка', 'scetka'],
    ['цыплёнок', 'tsiplenok'],
    ['яблоко', 'yabloko'],
    ['люцерна', 'lyutserna'],
    ['жеребёнок', 'jerebenok'],
    ['хачмаз', 'xacmaz'],
    ['шеки', 'seki'],
    ['Губа', 'guba'],
    ['сеялка', 'seyalka'],
    ['подъезд', 'podezd'],
  ])('transliterates Russian Cyrillic: %s → %s', (input, out) => {
    expect(normalizeText(input)).toBe(out);
  });

  it('transliterates Azerbaijani Cyrillic letters', () => {
    expect(normalizeText('Ҹәлилабад')).toBe('celilabad');
    expect(normalizeText('ҝөјчај')).toBe('goycay');
    expect(normalizeText('һүнәр')).toBe('huner');
  });

  it('meets the folded Latin spelling, so Cyrillic and Latin queries match the same text', () => {
    expect(normalizeText('картошка')).toBe(normalizeText('kartoşka'));
    expect(normalizeText('трактор')).toBe(normalizeText('TRAKTOR'));
  });

  it('transliterate leaves Latin text alone', () => {
    expect(transliterate('traktor 82')).toBe('traktor 82');
  });
});

describe('stemWord', () => {
  it.each([
    ['torpaqlar', 'torpaq'],
    ['torpaqlari', 'torpaq'],
    ['inekler', 'inek'],
    ['sekide', 'seki'],
    ['qubadan', 'quba'],
    ['traktoru', 'traktor'],
    ['kombayna', 'kombayn'],
    ['bagda', 'bag'],
    ['pomidori', 'pomidor'],
    ['korova', 'korov'],
    ['bakiya', 'baki'],
  ])('%s → %s', (word, stem) => {
    expect(stemWord(word)).toBe(stem);
  });

  it('never shortens a stem below 3 letters', () => {
    expect(stemWord('ari')).toBe('ari');
    expect(stemWord('ota')).toBe('ota');
    expect(stemWord('lar')).toBe('lar');
    expect(stemWord('bala')).toBe('bal');
  });

  it('leaves words with digits alone', () => {
    expect(stemWord('t40a')).toBe('t40a');
  });
});

describe('tokenize', () => {
  it('normalises, stems, de-duplicates by stem and drops 1-letter words', () => {
    expect(tokenize('Traktorlar, traktor a MTZ-82').map((t) => t.stem)).toEqual(['traktor', 'mtz', '82']);
  });

  it('keeps the typed spelling', () => {
    expect(tokenize('Картошка')[0]).toEqual({ raw: 'Картошка', norm: 'kartoska', stem: 'kartosk' });
  });

  it('caps the number of words', () => {
    expect(tokenize('aa bb cc dd ee ff gg hh')).toHaveLength(6);
  });

  it('is empty for empty input', () => {
    expect(tokenize(undefined)).toEqual([]);
    expect(tokenize(' ,. ')).toEqual([]);
  });
});

describe('normalizeQuery', () => {
  it('collapses punctuation and spaces', () => {
    expect(normalizeQuery('  Şəki,   10 sot! ')).toBe('seki 10 sot');
    expect(normalizeQuery('20 000 ₼')).toBe('20 000 ₼');
  });
});

describe('trigramSimilarity (pg_trgm similarity)', () => {
  it('matches pg_trgm on known pairs', () => {
    // similarity('pamidor', 'pomidor') = 5 / 11 in PostgreSQL.
    expect(trigramSimilarity('pamidor', 'pomidor')).toBeCloseTo(5 / 11, 5);
    expect(trigramSimilarity('traktor', 'traktor')).toBe(1);
    expect(trigramSimilarity('abc', 'xyz')).toBe(0);
  });

  it('is high enough for common typos', () => {
    expect(trigramSimilarity('traktr', 'traktor')).toBeGreaterThanOrEqual(0.4);
    expect(trigramSimilarity('kartop', 'kartof')).toBeGreaterThanOrEqual(0.4);
  });
});
