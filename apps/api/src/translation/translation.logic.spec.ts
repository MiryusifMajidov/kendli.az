import { describe, expect, it } from 'vitest';
import {
  assembleResults,
  detectLang,
  normalizeLang,
  otherLang,
  rateLimitKey,
  sourceHash,
  translatableTexts,
} from './translation.logic.js';

describe('detectLang', () => {
  it('detects Azerbaijani Latin text', () => {
    expect(detectLang('Satılır: 2 hektar torpaq, su var. Qiymət razılaşma yolu ilə.')).toBe('az');
  });

  it('detects Russian Cyrillic text', () => {
    expect(detectLang('Продаётся трактор МТЗ-82, в хорошем состоянии')).toBe('ru');
  });

  it('defaults to az for text without letters', () => {
    expect(detectLang('')).toBe('az');
    expect(detectLang('123 456 !!!')).toBe('az');
  });

  it('uses the 30% Cyrillic threshold', () => {
    // 3 Cyrillic of 10 letters = 30% -> not more than 30%
    expect(detectLang('абв abcdefg')).toBe('az');
    // 4 of 10 = 40%
    expect(detectLang('абвг abcdef')).toBe('ru');
  });

  it('ignores digits and punctuation when counting', () => {
    expect(detectLang('трактор 2020, 50000 AZN')).toBe('ru');
  });
});

describe('sourceHash', () => {
  it('is a 64-char hex sha256', () => {
    expect(sourceHash('salam')).toMatch(/^[0-9a-f]{64}$/);
    expect(sourceHash('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('is stable and distinguishes texts exactly', () => {
    expect(sourceHash('Qoyun satılır')).toBe(sourceHash('Qoyun satılır'));
    expect(sourceHash('Qoyun satılır')).not.toBe(sourceHash('qoyun satılır'));
  });
});

describe('normalizeLang / otherLang / rateLimitKey', () => {
  it('trusts a valid stored lang and detects otherwise', () => {
    expect(normalizeLang('ru', 'latin text')).toBe('ru');
    expect(normalizeLang('en', 'Продаю')).toBe('ru');
    expect(normalizeLang(null, 'Satılır')).toBe('az');
  });

  it('flips the language', () => {
    expect(otherLang('az')).toBe('ru');
    expect(otherLang('ru')).toBe('az');
  });

  it('keys by user when signed in, else by ip', () => {
    expect(rateLimitKey('u1', '1.2.3.4')).toBe('translate:rl:u:u1');
    expect(rateLimitKey(undefined, '1.2.3.4')).toBe('translate:rl:ip:1.2.3.4');
  });
});

describe('translatableTexts / assembleResults', () => {
  it('dedupes and skips blank texts', () => {
    expect(translatableTexts(['Traktor', '', '  ', 'Traktor', 'Yeni'])).toEqual(['Traktor', 'Yeni']);
  });

  it('maps each input to its translation in order and keeps blanks', () => {
    const byHash = new Map([
      [sourceHash('Traktor'), 'Трактор'],
      [sourceHash('Yeni'), 'Новый'],
    ]);
    expect(assembleResults(['Traktor', '', 'Yeni', 'Traktor'], byHash)).toEqual(['Трактор', '', 'Новый', 'Трактор']);
  });

  it('fails loudly instead of returning undefined for a missing translation', () => {
    expect(() => assembleResults(['Traktor'], new Map())).toThrow();
  });
});
