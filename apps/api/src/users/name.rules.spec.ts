import { describe, expect, it } from 'vitest';
import { nameAllowed } from './name.rules.js';

describe('nameAllowed', () => {
  it.each([
    'siftə.az', 'SİFTƏ.AZ', 'Sifte az komandası', 's i f t ə . a z', 'siftəaz', 'Siftə', 'Siftə dəstək', 'Siftə rəsmi',
    'Dəstək', 'Dəstək xidməti', 'Admin', 'ADMİN', 'A d m i n', 'Ádmin', 'Ａｄｍｉｎ', 'Аdmin', 'Əli (moderator)', 'Support',
    'Поддержка', 'Служба поддержки', 'Модератор', 'администратор',
  ])('refuses the official-looking name %s', (name) => {
    expect(nameAllowed(name)).toBe(false);
  });

  it.each(['Əli\u200B', '\u202EilƏ', 'Əli\nVəli', 'Ə\u00ADli', '\u3164', '\u2800', 'Ad\uFE0Fmin', 'A\u200Ddmin'])('refuses invisible characters: %j', (name) => {
    expect(nameAllowed(name)).toBe(false);
  });

  it.each([
    'Əli Məmmədov', 'Siftə Bağları', 'Siftə Azər', 'Toxum dəstəyi MMC', 'Fermer Dəstək Mərkəzi', 'Adminə', 'Наиля Гусейнова',
    'Андрей', "Al'bina O'Neil", 'Qarabağ-Aqro 2020', '👨‍🌾 Rəşad', 'Bağ ❤️', 'Ş', '777',
  ])('allows %s', (name) => {
    expect(nameAllowed(name)).toBe(true);
  });
});
