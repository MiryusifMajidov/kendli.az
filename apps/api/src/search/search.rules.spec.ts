import { CreateSavedSearch, MapQuery, SearchQuery } from './search.dto.js';
import {
  areaRangesFromSot, unitPriceRanges, azFold, buildFilterSpec, canViewListing, containsPattern, manatToQepik, parseBbox, photoUrls, splitWords,
} from './search.rules.js';

describe('azFold', () => {
  it('folds Azerbaijani letters in both cases', () => {
    expect(azFold('ƏKİN SAHƏSİ')).toBe('ekin sahesi');
    expect(azFold('Göyçay şəhəri, Ağdaş')).toBe('goycay seheri, agdas');
    expect(azFold('Işıq Üzüm Çay')).toBe('isiq uzum cay');
  });

  it('leaves other accents to SQL az_fold and keeps Cyrillic letters intact', () => {
    expect(azFold('Café')).toBe('café');
    expect(azFold('Трактор')).toBe('трактор');
    expect(azFold('Новый район')).toBe('новый район');
  });

  it('treats decomposed Azerbaijani letters like composed ones', () => {
    expect(azFold('Şəki')).toBe('seki');
    expect(azFold('İlk')).toBe('ilk');
  });
});

describe('splitWords', () => {
  it('returns no words for empty input', () => {
    expect(splitWords(undefined)).toEqual([]);
    expect(splitWords('   ')).toEqual([]);
  });

  it('folds, splits on punctuation, drops 1-letter words and duplicates', () => {
    expect(splitWords('Torpaq, Şəki  torpaq a')).toEqual(['torpaq', 'seki']);
  });

  it('caps the number of words', () => {
    expect(splitWords('aa bb cc dd ee ff gg hh')).toHaveLength(6);
  });
});

describe('containsPattern', () => {
  it('escapes LIKE wildcards so they match literally', () => {
    expect(containsPattern('50%')).toBe('%50\\%%');
    expect(containsPattern('a_b\\c')).toBe('%a\\_b\\\\c%');
  });
});

describe('manatToQepik', () => {
  it('converts and rounds floating point noise', () => {
    expect(manatToQepik(12.5)).toBe(1250);
    expect(manatToQepik(0.29)).toBe(29);
    expect(manatToQepik(19.99)).toBe(1999);
    expect(manatToQepik(1.005)).toBe(101);
    expect(manatToQepik(10_000_000)).toBe(1_000_000_000);
  });
});

describe('areaRangesFromSot', () => {
  it('is empty without bounds', () => {
    expect(areaRangesFromSot(undefined, undefined)).toEqual([]);
  });

  it('expresses sot bounds in hectares for ha listings', () => {
    expect(areaRangesFromSot(50, 300)).toEqual([
      { unit: 'sot', min: 50, max: 300 },
      { unit: 'ha', min: 0.5, max: 3 },
    ]);
    expect(areaRangesFromSot(undefined, 100)).toEqual([
      { unit: 'sot', min: undefined, max: 100 },
      { unit: 'ha', min: undefined, max: 1 },
    ]);
  });
});

describe('SearchQuery + buildFilterSpec', () => {
  const parse = (q: Record<string, string>) => SearchQuery.parse(q);

  it('applies defaults', () => {
    const q = parse({});
    expect(q).toMatchObject({ sort: 'newest', page: 1, limit: 20 });
    expect(buildFilterSpec(q)).toEqual({
      category: undefined, dealType: undefined, typeId: undefined, districtId: undefined,
      priceTotalMinQ: undefined, priceTotalMaxQ: undefined, unitPrice: undefined,
      areaRanges: [], features: [], textTerms: [],
    });
  });

  it('converts manat to qəpik for total and unit prices', () => {
    const spec = buildFilterSpec(parse({ priceMin: '100', priceMax: '2500.5', unit: 'kq', unitPriceMax: '1.2' }));
    expect(spec.priceTotalMinQ).toBe(10_000);
    expect(spec.priceTotalMaxQ).toBe(250_050);
    expect(spec.unitPrice).toEqual({ unit: 'kq', minQ: undefined, maxQ: 120 });
  });

  it('turns area and feature filters into a land-only search', () => {
    const spec = buildFilterSpec(parse({ areaMinSot: '200', features: 'hasWater,nearRoad,hasWater' }));
    expect(spec.category).toBe('land');
    expect(spec.features).toEqual(['hasWater', 'nearRoad']);
    expect(spec.areaRanges).toContainEqual({ unit: 'ha', min: 2, max: undefined });
  });

  it('builds one folded, stemmed word-start term per word', () => {
    const terms = buildFilterSpec(parse({ q: 'Şəkidə Torpaqlar' })).textTerms;
    expect(terms.map((t) => t.exact)).toEqual(['\\mseki', '\\mtorpaq']);
    expect(terms[1]!.synonyms).toContain('\\mzeml');
    expect(terms[1]!.fuzzy).toBe('torpaq');
  });

  it.each([
    [{ priceMin: '10', priceMax: '5' }],
    [{ unitPriceMin: '1' }],
    [{ areaMinSot: '5', category: 'machinery' }],
    [{ features: 'hasPool' }],
    [{ page: '51' }],
    [{ limit: '41' }],
    [{ sort: 'random' }],
    [{ priceMin: '-1' }],
    [{ unit: 'litr' }],
    [{ q: 'x'.repeat(101) }],
  ])('rejects %j', (q) => {
    expect(SearchQuery.safeParse(q).success).toBe(false);
  });
});

describe('CreateSavedSearch', () => {
  it('accepts JSON numbers and feature arrays', () => {
    const r = CreateSavedSearch.parse({ label: ' Torpaq ', query: { priceMax: 5000, features: ['hasWater'] } });
    expect(r).toEqual({ label: 'Torpaq', query: { priceMax: 5000, features: ['hasWater'] } });
  });

  it('rejects long labels and invalid filters', () => {
    expect(CreateSavedSearch.safeParse({ label: 'x'.repeat(61), query: {} }).success).toBe(false);
    expect(CreateSavedSearch.safeParse({ label: 'ok', query: { priceMin: 9, priceMax: 1 } }).success).toBe(false);
  });
});

describe('parseBbox', () => {
  it('parses a bbox inside Azerbaijan', () => {
    expect(MapQuery.parse({ bbox: '47.1,40.2,48,41' }).bbox).toBe('47.1,40.2,48,41');
    expect(parseBbox('47.1,40.2,48,41')).toEqual({ minLng: 47.1, minLat: 40.2, maxLng: 48, maxLat: 41 });
    expect(parseBbox('44,38,51,42')).not.toBeNull();
  });

  it.each(['', '47,40,48', '47,40,48,41,1', 'a,40,48,41', '47,,48,41', '48,40,47,41', '47,41,48,40', '43.9,40,48,41', '47,40,51.1,41', '47,37,48,41', '47,40,48,42.5'])(
    'rejects %s',
    (raw) => expect(parseBbox(raw)).toBeNull(),
  );
});

describe('photoUrls', () => {
  it('builds sized webp urls and tolerates a trailing slash', () => {
    expect(photoUrls('/media/sifte-media/', 'listings/abc')).toEqual({
      1600: '/media/sifte-media/listings/abc/1600.webp',
      960: '/media/sifte-media/listings/abc/960.webp',
      400: '/media/sifte-media/listings/abc/400.webp',
    });
  });
});

describe('canViewListing', () => {
  const l = (status: string, sellerHidden = false) => ({ status, ownerId: 'u1', sellerHidden });

  it('shows active and sold listings to everyone and others only to the owner', () => {
    expect(canViewListing(l('active'), undefined)).toBe(true);
    expect(canViewListing(l('sold'), undefined)).toBe(true);
    expect(canViewListing(l('sold', true), 'u2')).toBe(false);
    expect(canViewListing(l('pending'), undefined)).toBe(false);
    expect(canViewListing(l('pending'), 'u2')).toBe(false);
    expect(canViewListing(l('rejected'), 'u1')).toBe(true);
  });

  it('hides listings of deleted or blocked sellers from everyone but the owner', () => {
    expect(canViewListing(l('active', true), undefined)).toBe(false);
    expect(canViewListing(l('active', true), 'u2')).toBe(false);
    expect(canViewListing(l('active', true), 'u1')).toBe(true);
  });
});

describe('unitPriceRanges', () => {
  it('converts between units that measure the same thing', () => {
    expect(unitPriceRanges({ unit: 'sot', maxQ: 10_000 })).toEqual([
      { unit: 'sot', maxQ: 10_000 }, { unit: 'ha', minQ: undefined, maxQ: 1_000_000 },
    ]);
    expect(unitPriceRanges({ unit: 'kq', minQ: 120 })[1]).toEqual({ unit: 'ton', minQ: 120_000, maxQ: undefined });
    expect(unitPriceRanges({ unit: 'ton', minQ: 50_000, maxQ: 120_000 })[1]).toEqual({ unit: 'kq', minQ: 50, maxQ: 120 });
  });
  it('rounds to whole qəpik inside the range', () => {
    expect(unitPriceRanges({ unit: 'ha', minQ: 333, maxQ: 777 })[1]).toEqual({ unit: 'sot', minQ: 4, maxQ: 7 });
  });
  it('keeps other units as they are', () => {
    expect(unitPriceRanges({ unit: 'gun', maxQ: 5 })).toEqual([{ unit: 'gun', maxQ: 5 }]);
  });
});
