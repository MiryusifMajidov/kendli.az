import { Module } from '@nestjs/common';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';
import { ListingDetailService } from './listing-detail.service.js';
import { SavedSearchesService } from './saved-searches.service.js';

/** Browse/search, map points, the full listing page and saved-search alerts. */
@Module({
  controllers: [SearchController],
  providers: [SearchService, ListingDetailService, SavedSearchesService],
  exports: [SearchService, ListingDetailService],
})
export class SearchModule {}
