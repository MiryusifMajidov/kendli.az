import { describe, expect, it } from 'vitest';
import { cardPhotoUrl } from './listing-cards.js';

describe('cardPhotoUrl', () => {
  it('points at the 400 px webp rendition of the photo prefix', () => {
    expect(cardPhotoUrl('https://cdn.test/m/', 'listings/l1/p1')).toBe('https://cdn.test/m/listings/l1/p1/400.webp');
  });
  it('is null without a photo', () => {
    expect(cardPhotoUrl('https://cdn.test', null)).toBeNull();
    expect(cardPhotoUrl('https://cdn.test', undefined)).toBeNull();
  });
});
