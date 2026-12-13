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
