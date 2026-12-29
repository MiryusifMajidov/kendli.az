import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { DB, type Database } from '../database/database.module.js';
import { comments, listings, translations } from '../database/schema/index.js';
import type { TranslateRequestInput, TranslateResponse } from './translation.dto.js';
import {
  assembleResults,
  COMMENT_VISIBLE_LISTING_STATUSES,
  normalizeLang,
  sourceHash,
  translatableTexts,
  type Lang,
} from './translation.logic.js';
import { TRANSLATOR, type TranslatorProvider } from './translator.provider.js';

interface SourceContent {
  title?: string;
  text: string;
  lang: Lang;
}

@Injectable()
export class TranslationService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(TRANSLATOR) private readonly translator: TranslatorProvider,
  ) {}

  async translate(req: TranslateRequestInput): Promise<TranslateResponse> {
    const source = await this.loadSource(req);
    if (source.lang === req.target) {
      return { title: source.title, text: source.text, target: req.target, cached: false, sameLanguage: true };
    }
    const parts = source.title === undefined ? [source.text] : [source.title, source.text];
    const { results, cached } = await this.translateCached(parts, source.lang, req.target);
    return source.title === undefined
      ? { text: results[0]!, target: req.target, cached }
      : { title: results[0]!, text: results[1]!, target: req.target, cached };
  }

  /** Translates texts through the cache; only misses reach the provider. Empty strings pass through. */
  async translateCached(texts: string[], source: Lang, target: Lang): Promise<{ results: string[]; cached: boolean }> {
    const pending = translatableTexts(texts);
    const pendingHashes = pending.map(sourceHash);

    const hits = pendingHashes.length
      ? await this.db
          .select({ sourceHash: translations.sourceHash, text: translations.text })
          .from(translations)
          .where(and(inArray(translations.sourceHash, pendingHashes), eq(translations.targetLang, target)))
      : [];
    const byHash = new Map(hits.map((h) => [h.sourceHash, h.text]));

    const misses = pending.filter((_, i) => !byHash.has(pendingHashes[i]!));
    if (misses.length) {
      const translated = await this.translator.translate(misses, source, target);
      const rows = misses.map((text, i) => ({
        sourceHash: sourceHash(text),
        targetLang: target,
        text: translated[i]!,
        provider: this.translator.name,
      }));
      await this.db.insert(translations).values(rows).onConflictDoNothing();
      for (const row of rows) byHash.set(row.sourceHash, row.text);
    }

    return { results: assembleResults(texts, byHash), cached: misses.length === 0 };
  }

  private async loadSource(req: TranslateRequestInput): Promise<SourceContent> {
    if (req.kind === 'listing') {
      const [row] = await this.db
        .select({ title: listings.title, description: listings.description, lang: listings.lang })
        .from(listings)
        .where(and(eq(listings.id, req.id), inArray(listings.status, ['active', 'sold'])))
        .limit(1);
      if (!row) throw new NotFoundException({ code: 'listing_not_found' });
      return { title: row.title, text: row.description, lang: normalizeLang(row.lang, `${row.title} ${row.description}`) };
    }
    // Comments are only public while their listing is (same rule as the comments list endpoint).
    const [row] = await this.db
      .select({ body: comments.body, lang: comments.lang })
      .from(comments)
      .innerJoin(listings, eq(listings.id, comments.listingId))
      .where(
        and(
          eq(comments.id, req.id),
          isNull(comments.deletedAt),
          inArray(listings.status, [...COMMENT_VISIBLE_LISTING_STATUSES]),
        ),
      )
      .limit(1);
    if (!row) throw new NotFoundException({ code: 'comment_not_found' });
    return { text: row.body, lang: normalizeLang(row.lang, row.body) };
  }
}
