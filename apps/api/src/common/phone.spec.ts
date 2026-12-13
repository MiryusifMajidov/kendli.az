import { describe, expect, it } from 'vitest';
import { normalizeAzPhone } from './phone.js';

describe('normalizeAzPhone', () => {
  it('accepts common spellings', () => {
    expect(normalizeAzPhone('050 123 45 67')).toBe('+994501234567');
    expect(normalizeAzPhone('+994 55 123-45-67')).toBe('+994551234567');
    expect(normalizeAzPhone('701234567')).toBe('+994701234567');
  });
  it('rejects landlines and foreign numbers', () => {
    expect(normalizeAzPhone('012 404 00 00')).toBeNull();
    expect(normalizeAzPhone('+90 532 123 45 67')).toBeNull();
  });
});
