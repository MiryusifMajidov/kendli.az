import { ServiceUnavailableException } from '@nestjs/common';
import type { Lang } from './translation.logic.js';

export const TRANSLATOR = Symbol('TRANSLATOR');

export type ProviderName = 'none' | 'google';

export interface TranslatorProvider {
  readonly name: ProviderName;
  /** Translates each text in order; returns one result per input. */
  translate(texts: string[], source: Lang, target: Lang): Promise<string[]>;
}

function unavailable(): never {
  throw new ServiceUnavailableException({ code: 'translation_unavailable' });
}

/** Used when no provider is configured: translation is simply not offered. */
export class NoneTranslator implements TranslatorProvider {
  readonly name = 'none' as const;
  translate(): Promise<string[]> {
    unavailable();
  }
}

const GOOGLE_URL = 'https://translation.googleapis.com/language/translate/v2';
const GOOGLE_TIMEOUT_MS = 8000;

interface GoogleResponse {
  data?: { translations?: { translatedText?: unknown }[] };
}

/** Google Cloud Translation v2 (Basic) over REST. */
export class GoogleTranslator implements TranslatorProvider {
  readonly name = 'google' as const;

  constructor(
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async translate(texts: string[], source: Lang, target: Lang): Promise<string[]> {
    let res: Response;
    try {
      res = await this.fetchFn(GOOGLE_URL, {
        method: 'POST',
        // Key in a header rather than the query string so it never lands in proxy/access logs.
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({ q: texts, source, target, format: 'text' }),
        signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
      });
    } catch {
      unavailable();
    }
    if (!res.ok) unavailable();
    let body: GoogleResponse;
    try {
      // Reading the body can still fail (timeout abort mid-stream, non-JSON error page).
      body = (await res.json()) as GoogleResponse;
    } catch {
      unavailable();
    }
    const out = body?.data?.translations?.map((t) => t.translatedText);
    if (!out || out.length !== texts.length || !out.every((t): t is string => typeof t === 'string')) unavailable();
    return out;
  }
}

export function createTranslator(provider: ProviderName, googleKey: string | undefined): TranslatorProvider {
  if (provider === 'google' && googleKey) return new GoogleTranslator(googleKey);
  return new NoneTranslator();
}
