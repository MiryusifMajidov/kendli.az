import { Body, Controller, Delete, Get, Headers, HttpCode, Ip, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { PUBLIC_READ_THROTTLE } from '../common/throttle.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  CreateSavedSearch, LogSearch, MapQuery, SearchQuery, SuggestQuery,
  type CreateSavedSearchInput, type LogSearchInput, type MapQueryInput, type SearchQueryInput, type SuggestQueryInput,
} from './search.dto.js';
import { SearchService } from './search.service.js';
import { ListingDetailService } from './listing-detail.service.js';
import { SavedSearchesService } from './saved-searches.service.js';
import { SuggestService } from './suggest.service.js';
import { SearchLogService } from './search-log.service.js';

/** The text a search is counted under: the corrected query when the results came from it. */
export function loggedQuery(q: string, result: { total: number; correctedFrom?: string; didYouMean?: string }): string {
  return result.correctedFrom && result.didYouMean ? result.didYouMean : q;
}

@ApiTags('search')
@Controller()
export class SearchController {
  constructor(
    private readonly search: SearchService,
    private readonly detail: ListingDetailService,
    private readonly saved: SavedSearchesService,
    private readonly suggestions: SuggestService,
    private readonly searchLog: SearchLogService,
  ) {}

  @Get('search/listings')
  @Throttle(PUBLIC_READ_THROTTLE)
  async searchListings(@Query(new ZodValidationPipe(SearchQuery)) q: SearchQueryInput, @Ip() ip: string) {
    const result = await this.search.search(q);
    // A submitted search (page 1 with text) feeds popular suggestions; anonymous and never awaited.
    // When the results came from a spelling correction, the corrected text is what is counted, so typos
    // never become popular suggestions.
    if (q.page === 1 && q.q) void this.searchLog.record(loggedQuery(q.q, result), ip, result.total);
    return result;
  }

  /** Type-ahead: listing types, live listing titles and other people's popular searches. */
  @Get('search/suggest')
  @Throttle({ default: { limit: 90, ttl: 60_000 } })
  suggest(@Query(new ZodValidationPipe(SuggestQuery)) q: SuggestQueryInput) {
    return this.suggestions.suggest(q.q, q.lang);
  }

  /** Apps that search without page 1 of /search/listings (or offline) report submitted searches here. */
  @Post('search/log')
  @HttpCode(204)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async logSearch(@Body(new ZodValidationPipe(LogSearch)) body: LogSearchInput, @Ip() ip: string): Promise<void> {
    const q = body.q.trim();
    if (!q) return;
    const result = await this.search.search(SearchQuery.parse({ q, smart: '1', limit: 1 }));
    await this.searchLog.record(loggedQuery(q, result), ip, result.total);
  }

  @Get('listings/map')
  @Throttle(PUBLIC_READ_THROTTLE)
  map(@Query(new ZodValidationPipe(MapQuery)) q: MapQueryInput) {
    return this.search.mapPoints(q);
  }

  @Get('listings/:id/full')
  @Throttle(PUBLIC_READ_THROTTLE)
  async full(@Param('id', new ParseUUIDPipe()) id: string, @Headers('authorization') authorization?: string) {
    return this.detail.getFull(id, await this.detail.viewerIdFrom(authorization));
  }

  @Get('me/saved-searches')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  listSaved(@CurrentUserId() userId: string) {
    return this.saved.list(userId);
  }

  @Post('me/saved-searches')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  createSaved(@CurrentUserId() userId: string, @Body(new ZodValidationPipe(CreateSavedSearch)) body: CreateSavedSearchInput) {
    return this.saved.create(userId, body);
  }

  @Delete('me/saved-searches/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(204)
  removeSaved(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.saved.remove(userId, id);
  }
}
