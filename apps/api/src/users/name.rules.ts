import { foldText } from '../moderation/moderation.rules.js';

/** Characters nobody can see: control, zero-width, bidirectional marks, line separators, blank fillers. */
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]/u;
/** Joiners and style marks are an ordinary part of emoji such as 👨‍🌾. */
const EMOJI_STYLE = /(?<=\p{Emoji})\uFE0F/gu;
const EMOJI_JOINER = /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}])\u200D(?=\p{Extended_Pictographic})/gu;

/** Cyrillic letters that look like Latin ones, for names such as "Аdmin" with a Cyrillic "А". */
const LOOKALIKES: Record<string, string> = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', т: 't', і: 'i', м: 'm', к: 'k', ѕ: 's' };

/** The brand with its domain in any spacing: "siftə.az", "sifte az", "s i f t ə a z". */
const BRAND_DOMAIN = /(?<!\S)s ?i ?f ?t ?e ?a ?z(?!\S)/;
/** Refused as a separate word anywhere in the name. */
const STAFF_WORDS = new Set([
  'admin', 'administrator', 'administrasiya', 'moderator', 'support',
  'админ', 'администратор', 'администрация', 'модератор', 'поддержка', 'поддержки', 'техподдержка',
]);
/** Ordinary words that real sellers use too ("Toxum dəstəyi"), so they are refused only as the whole name. */
const WHOLE_NAMES = new Set(['sifte', 'destek', 'texnikidestek', 'destekxidmeti']);
/** Refused next to the brand word. */
const OFFICIAL_WORD = /(?<!\S)(destek|desteyi|komanda|resmi|команда|официальн|служба)/;

/** Folded words separated by single spaces; accents and punctuation do not matter. */
function words(name: string): string {
  const plain = foldText(name.normalize('NFKD').replace(/\p{M}/gu, ''));
  return plain.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** False for names with invisible characters and names that pass for the platform or its staff. */
export function nameAllowed(name: string): boolean {
  if (INVISIBLE.test(name.replace(EMOJI_STYLE, '').replace(EMOJI_JOINER, ''))) return false;
  const folded = words(name);
  const latin = folded.replace(/[аеортсімкѕ]/g, (ch) => LOOKALIKES[ch] ?? ch);
  return ![folded, latin].some((text) => {
    const whole = text.replaceAll(' ', '');
    const parts = text.split(' ');
    return (
      BRAND_DOMAIN.test(text) ||
      parts.some((w) => STAFF_WORDS.has(w)) ||
      STAFF_WORDS.has(whole) ||
      WHOLE_NAMES.has(whole) ||
      (parts.includes('sifte') && OFFICIAL_WORD.test(text))
    );
  });
}
