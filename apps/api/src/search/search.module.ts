import { Module } from '@nestjs/common';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';
import { ListingDetailService } from './listing-detail.service.js';
import { SavedSearchesService } from './saved-searches.service.js';
import { SearchTermsService } from './search-terms.service.js';
import { SearchLogService } from './search-log.service.js';
import { SuggestService } from './suggest.service.js';

/** Browse/search (smart text matching, suggestions, popular searches), map points, the full listing page and saved-search alerts. */
@Module({
  controllers: [SearchController],
  providers: [SearchService, ListingDetailService, SavedSearchesService, SearchTermsService, SearchLogService, SuggestService],
  exports: [SearchService, ListingDetailService],
})
export class SearchModule {}
