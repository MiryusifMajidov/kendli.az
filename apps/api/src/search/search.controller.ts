import { Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  CreateSavedSearch, MapQuery, SearchQuery,
  type CreateSavedSearchInput, type MapQueryInput, type SearchQueryInput,
} from './search.dto.js';
import { SearchService } from './search.service.js';
import { ListingDetailService } from './listing-detail.service.js';
import { SavedSearchesService } from './saved-searches.service.js';

@ApiTags('search')
@Controller()
export class SearchController {
  constructor(
    private readonly search: SearchService,
    private readonly detail: ListingDetailService,
    private readonly saved: SavedSearchesService,
  ) {}

  @Get('search/listings')
  searchListings(@Query(new ZodValidationPipe(SearchQuery)) q: SearchQueryInput) {
    return this.search.search(q);
  }

  @Get('listings/map')
  map(@Query(new ZodValidationPipe(MapQuery)) q: MapQueryInput) {
    return this.search.mapPoints(q);
  }

  @Get('listings/:id/full')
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
