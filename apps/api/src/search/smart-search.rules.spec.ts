import { describe, expect, it } from 'vitest';
import { SearchQuery } from './search.dto.js';
import { tokenize } from './search.normalize.js';
import {
  applyCorrections, applyParsedQuery, buildTextTerms, closestTerm, correctQuery, displayQuery, isPrefixMatch, logRejection,
  mergeSuggestions, wordStartPattern, type SuggestionCandidate, type TermCandidate,
} from './smart-search.rules.js';
import { SYNONYM_GROUPS, dictionaryTerms, expandWord, termKey } from './synonyms.js';

describe('synonym dictionary', () => {
  it('has at least 150 groups and no empty terms', () => {
    expect(SYNONYM_GROUPS.length).toBeGreaterThanOrEqual(150);
    for (const g of SYNONYM_GROUPS) {
      expect(g.terms.length).toBeGreaterThan(0);
      for (const t of [...g.terms, ...(g.typos ?? [])]) expect(termKey(t)).not.toBe('');
    }
  });

  it.each([
    ['картошка', 'kartof'],
    ['kartof', 'kartosk'],
    ['помидор', 'tomat'],
    ['xiyar', 'ogurets'],
    ['alma', 'yablok'],
    ['fındıq', 'funduk'],
    ['nar', 'granat'],
    ['buğda', 'psenits'],
    ['taxıl', 'zerno'],
    ['arpa', 'yacmen'],
    ['qarğıdalı', 'kukuruz'],
    ['yonca', 'lyutsern'],
    ['saman', 'solom'],
    ['inək', 'korov'],
    ['mal', 'krs'],
    ['düyə', 'telk'],
    ['qoyun', 'ovts'],
    ['keçi', 'koz'],
    ['toyuq', 'kurits'],
    ['arı', 'pcel'],
    ['bal', 'med'],
    ['MTZ', 'belarus'],
    ['трактор', 'diraktor'],
    ['kombayn', 'kombain'],
    ['kotan', 'plug'],
    ['səpən', 'seyalk'],
    ['çiləyici', 'opriskivatel'],
    ['qoşqu', 'pritsep'],
    ['şum', 'vspask'],
    ['biçin', 'ubork'],
    ['istixana', 'teplits'],
    ['damcı', 'kapelniy'],
    ['baytar', 'veterinar'],
    ['torpaq', 'zeml'],
    ['bağ', 'sad'],
    ['sot', 'sotk'],
    ['icarə', 'aren'],
  ])('%s expands to include %s', (word, synonym) => {
    const [token] = tokenize(word);
    const { synonyms } = expandWord(token!.stem, token!.norm);
    expect(synonyms).toContain(synonym);
  });

  it('does not repeat the word itself or use too-short expansions', () => {
    const { synonyms } = expandWord('ot');
    expect(synonyms).not.toContain('ot');
    expect(synonyms.every((s) => s.length >= 3)).toBe(true);
    expect(synonyms).toContain('seno');
  });

  it('expands a misspelt known term through the closest group, as fuzzy', () => {
    const { synonyms, fuzzySynonyms } = expandWord('kortosk');
    expect(synonyms).toEqual([]);
    expect(fuzzySynonyms).toContain('kartof');
  });

  it('lists typos with their main term for did-you-mean', () => {
    expect(dictionaryTerms()).toContainEqual({ norm: 'pamidor', display: 'pomidor', typo: true });
  });
});

describe('buildTextTerms', () => {
  it('builds exact, synonym and fuzzy parts per word', () => {
    const [t] = buildTextTerms('Картошка');
    expect(t!.exact).toBe('\\mkartosk');
    expect(t!.synonyms).toContain('\\mkartof');
    expect(t!.fuzzy).toBe('kartosk');
  });

  it('skips typo matching for short words and numbers', () => {
    const terms = buildTextTerms('ot 82');
    expect(terms.map((t) => t.fuzzy)).toEqual([undefined, undefined]);
  });

  it('escapes regex characters and spans multi-word synonyms', () => {
    expect(wordStartPattern('a.bc')).toBe('\\ma\\.bc');
    expect(wordStartPattern('mal qara')).toBe('\\mmal\\s+qara');
  });

  it('matches stems of up to 3 letters as whole words with endings only', () => {
    const re = new RegExp(wordStartPattern('bal').replace('\\m', '\\b').replace('\\M', '\\b'));
    expect(['bal', 'bali', 'ballar', 'baldan'].every((w) => re.test(w))).toBe(true);
    expect(['balqabaq', 'baliq'].some((w) => re.test(w))).toBe(false);
    expect(wordStartPattern('kartof')).toBe('\\mkartof');
  });

  it('ranks synonyms reached through a misspelt dictionary word like a typo', () => {
    const [t] = buildTextTerms('kortoska');
    expect(t!.synonyms).toEqual([]);
    expect(t!.typoSynonyms).toContain('\\mkartof');
  });
});

describe('mergeSuggestions', () => {
  const c = (text: string, kind: SuggestionCandidate['kind'], score = 0.5, extra: Partial<SuggestionCandidate> = {}) =>
    ({ text, kind, score, ...extra }) as SuggestionCandidate;

  it('puts prefix matches first, then type > popular > listing', () => {
    const out = mergeSuggestions(
      [
        c('Satılır traktor MTZ', 'listing', 0.9),
        c('Köhnə traktr', 'popular', 0.3),
        c('traktor Quba', 'popular', 0.6, { weight: 10 }),
        c('Traktor', 'type', 1, { category: 'machinery', typeId: 6 }),
        c('Taxta', 'listing', 0.45),
      ],
      'trak',
    );
    expect(out.map((s) => s.text)).toEqual(['Traktor', 'traktor Quba', 'Köhnə traktr', 'Satılır traktor MTZ', 'Taxta']);
    expect(out[0]).toEqual({ text: 'Traktor', kind: 'type', category: 'machinery', typeId: 6 });
  });

  it('de-duplicates by normalised text, keeping the better-ranked entry', () => {
    const out = mergeSuggestions(
      [c('Kartoşka', 'listing'), c('kartoska', 'popular'), c('KARTOŞKA ', 'listing')],
      'kart',
    );
    expect(out).toEqual([{ text: 'kartoska', kind: 'popular' }]);
  });

  it('caps the list at 8 and drops blank texts', () => {
    const many = Array.from({ length: 20 }, (_, i) => c(`alma ${i}`, 'listing'));
    expect(mergeSuggestions([...many, c('  ', 'popular')], 'alma')).toHaveLength(8);
  });

  it('isPrefixMatch looks at every word', () => {
    expect(isPrefixMatch('Satılır Traktor', 'trak')).toBe(true);
    expect(isPrefixMatch('Satılır Traktor', 'rak')).toBe(false);
    expect(isPrefixMatch('Трактор', 'trak')).toBe(true);
  });
});

describe('did you mean', () => {
  const candidates: TermCandidate[] = [
    ...dictionaryTerms(),
    { norm: 'traktor', display: 'traktor' },
    { norm: 'satilir', display: 'satılır' },
  ];

  it('corrects known typos to the main term', () => {
    expect(closestTerm('pamidor', candidates)?.display).toBe('pomidor');
  });

  it('corrects unknown misspellings by trigram similarity', () => {
    expect(closestTerm('traktr', candidates)?.display).toBe('traktor');
    expect(closestTerm('kombayin', candidates)?.display).toBe('kombayn');
  });

  it('leaves known words and inflections alone', () => {
    expect(closestTerm('traktor', candidates)).toBeNull();
    expect(closestTerm('traktorlar', candidates)).toBeNull();
    expect(closestTerm('pomidor', candidates)).toBeNull();
    expect(closestTerm('ab', candidates)).toBeNull();
    expect(closestTerm('qwzx', candidates)).toBeNull();
  });

  it('answers in the script the user typed', () => {
    expect(closestTerm('памидор', candidates)?.display).toBe('pomidor');
    expect(closestTerm('помидоор', candidates)?.display).toMatch(/помидор/);
  });

  it('rewrites only the misspelt words of a query', () => {
    expect(correctQuery('Şəkidə pamidor 2 ton', candidates)).toBe('Şəkidə pomidor 2 ton');
    expect(correctQuery('traktor satılır', candidates)).toBeNull();
    expect(applyCorrections('a  b', new Map())).toBeNull();
  });
});

describe('logRejection', () => {
  it.each([
    ['a', 'too_short'],
    ['  ', 'too_short'],
    ['!!', 'too_short'],
    ['x'.repeat(61), 'too_long'],
    ['050 555 12 34', 'phone_like'],
    ['+994 (50) 555-12-34', 'phone_like'],
    ['traktor 0505551234', 'phone_like'],
    ['https://example.com/x', 'url'],
    ['www.traktor', 'url'],
    ['kendli.az', 'url'],
    ['me@mail', 'url'],
    ['karta köçürün', 'banned'],
    ['предоплата', 'banned'],
  ])('rejects %s (%s)', (q, reason) => {
    expect(logRejection(q)).toBe(reason);
  });

  it.each(['traktor', 'Şəkidə 10 sot torpaq 20 minə qədər', 'MTZ 82', '20 000 ₼', 'ot'])('accepts %s', (q) => {
    expect(logRejection(q)).toBeNull();
  });

  it('displays trimmed single-spaced text', () => {
    expect(displayQuery('  Kartof   Quba ')).toBe('Kartof Quba');
  });
});

describe('applyParsedQuery', () => {
  const q = (raw: Record<string, string>) => SearchQuery.parse({ smart: '1', ...raw });

  it('turns parsed parts into filters and keeps the rest as text', () => {
    const out = applyParsedQuery(q({ q: 'x' }), { districtId: 56, category: 'land', areaSot: 10, priceMaxQ: 2_000_000 }, 'bağ');
    expect(out).toMatchObject({ q: 'bağ', districtId: 56, category: 'land', areaMinSot: 10, priceMax: 20_000 });
  });

  it('never overrides explicit filters', () => {
    const out = applyParsedQuery(
      q({ q: 'x', districtId: '1', priceMax: '500', category: 'machinery' }),
      { districtId: 56, category: 'land', areaSot: 10, priceMaxQ: 2_000_000 },
      '',
    );
    expect(out).toMatchObject({ districtId: 1, priceMax: 500, category: 'machinery' });
    expect(out.areaMinSot).toBeUndefined();
    expect(out.q).toBeUndefined();
  });

  it('drops a parsed cap below an explicit minimum price', () => {
    const out = applyParsedQuery(q({ q: 'x', priceMin: '30000' }), { priceMaxQ: 2_000_000 }, '');
    expect(out.priceMax).toBeUndefined();
  });
});
