/** Units a seller can price in, per category. The UI shows only the unit the seller chose. */
export const UNITS = {
  land: ['sot', 'ha'],
  product: ['kq', 'ton', 'eded', 'yeshik', 'kise'],
  animal: ['bas'],
  machineryRent: ['saat', 'gun', 'ay'],
  service: ['sot', 'ha', 'saat'],
} as const;

export type Unit = (typeof UNITS)[keyof typeof UNITS][number];

/** Azerbaijani labels for each unit (RU labels live in the i18n files of each app). */
export const UNIT_LABEL_AZ: Record<Unit, string> = {
  sot: 'sot',
  ha: 'hektar',
  kq: 'kq',
  ton: 'ton',
  eded: 'ədəd',
  yeshik: 'yeşik',
  kise: 'kisə',
  bas: 'baş',
  saat: 'saat',
  gun: 'gün',
  ay: 'ay',
};

/** Russian labels for each unit (short forms, as printed after a price). */
export const UNIT_LABEL_RU: Record<Unit, string> = {
  sot: 'сот',
  ha: 'га',
  kq: 'кг',
  ton: 'т',
  eded: 'шт',
  yeshik: 'ящик',
  kise: 'мешок',
  bas: 'гол.',
  saat: 'час',
  gun: 'день',
  ay: 'мес.',
};

export type Lang = 'az' | 'ru';

/** Label of a unit in the given language; unknown units are returned unchanged. */
export function unitLabel(unit: string, lang: Lang = 'az'): string {
  const table = lang === 'ru' ? UNIT_LABEL_RU : UNIT_LABEL_AZ;
  return Object.prototype.hasOwnProperty.call(table, unit) ? table[unit as Unit] : unit;
}
