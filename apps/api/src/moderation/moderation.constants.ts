/**
 * Editable word lists for the automatic listing check. Entries are matched as whole words after
 * folding (lowercase, Azerbaijani letters to Latin base letters), so write them in any case.
 * A trailing "*" matches any ending, which covers Russian and Azerbaijani suffixes.
 */
export const BANNED_WORDS = {
  /** Classic "pay first" scams: the buyer is pushed to send money before seeing the goods. */
  scam: [
    'əvvəlcədən ödəniş',
    'qabaqcadan ödəniş',
    'beh göndər*',
    'karta köçür*',
    'kartdan köçür*',
    'предоплат*',
    'оплата вперед',
    'переведите на карту',
    'перевод на карту',
  ],
  /** Insults that have no place in a classified ad. Kept short and mild on purpose. */
  offensive: ['əclaf', 'rəzil', 'сволоч*', 'мразь'],
} as const;

export type BannedWordGroup = keyof typeof BANNED_WORDS;

/** Price limits in qəpik. 1 hektar = 100 sot. */
export const PRICE_LIMITS = {
  landMinPerSotQ: 100,
  landMaxPerSotQ: 10_000_000,
  maxTotalQ: 1_000_000_000,
} as const;

export const MAX_LISTINGS_PER_DAY = 20;
export const AUTO_HIDE_REPORT_COUNT = 3;
export const VERIFICATION_IMAGE_RETENTION_DAYS = 30;
export const SIGNED_URL_TTL_S = 600;
export const PAGE_SIZE = 30;

export const FlagCodes = {
  BannedScam: 'banned_words_scam',
  BannedOffensive: 'banned_words_offensive',
  LandPriceTooLow: 'price_land_too_low',
  LandPriceTooHigh: 'price_land_too_high',
  TotalPriceTooHigh: 'price_total_too_high',
  TooManyListings: 'too_many_listings_24h',
  AutoHiddenReports: 'auto_hidden_reports',
} as const;
