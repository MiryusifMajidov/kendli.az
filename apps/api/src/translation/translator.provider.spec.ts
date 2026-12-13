import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { createTranslator, GoogleTranslator, NoneTranslator } from './translator.provider.js';

describe('createTranslator', () => {
  it('selects google when configured with a key', () => {
    expect(createTranslator('google', 'k')).toBeInstanceOf(GoogleTranslator);
  });

  it('falls back to none without a key or when disabled', () => {
    expect(createTranslator('google', undefined)).toBeInstanceOf(NoneTranslator);
    expect(createTranslator('none', 'k')).toBeInstanceOf(NoneTranslator);
  });
});

describe('NoneTranslator', () => {
  it('throws translation_unavailable', () => {
    expect(() => new NoneTranslator().translate()).toThrow(ServiceUnavailableException);
  });
});

describe('GoogleTranslator', () => {
  it('sends a v2 text request and returns translations in order', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { translations: [{ translatedText: 'Трактор' }, { translatedText: 'Новый' }] } })),
    );
    const out = await new GoogleTranslator('secret', fetchFn).translate(['Traktor', 'Yeni'], 'az', 'ru');
    expect(out).toEqual(['Трактор', 'Новый']);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).not.toContain('secret');
    expect(init.headers['x-goog-api-key']).toBe('secret');
    expect(JSON.parse(init.body)).toEqual({ q: ['Traktor', 'Yeni'], source: 'az', target: 'ru', format: 'text' });
  });

  it('maps HTTP errors to translation_unavailable', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('{}', { status: 403 }));
    await expect(new GoogleTranslator('k', fetchFn).translate(['a'], 'az', 'ru')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('maps malformed bodies to translation_unavailable', async () => {
    for (const body of ['not json', '{"data":{"translations":[{}]}}', '{"data":{"translations":[]}}']) {
      const fetchFn = vi.fn().mockResolvedValue(new Response(body));
      await expect(new GoogleTranslator('k', fetchFn).translate(['a'], 'az', 'ru')).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    }
  });

  it('maps network failures to translation_unavailable', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('ECONNRESET'));
    await expect(new GoogleTranslator('k', fetchFn).translate(['a'], 'az', 'ru')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
