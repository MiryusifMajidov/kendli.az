import { Module } from '@nestjs/common';
import { CommentsController } from './comments.controller.js';
import { CommentsService } from './comments.service.js';
import { EngagementController } from './engagement.controller.js';
import { EngagementJobs } from './engagement.jobs.js';
import { ListingEventsService } from './listing-events.service.js';
import { ListingStatsService } from './listing-stats.service.js';
import { OptionalUserResolver } from './optional-user.js';
import { ReactionsService } from './reactions.service.js';

@Module({
  controllers: [EngagementController, CommentsController],
  providers: [
    ReactionsService, CommentsService, ListingEventsService, ListingStatsService, EngagementJobs, OptionalUserResolver,
  ],
  exports: [ReactionsService, ListingStatsService, OptionalUserResolver],
})
export class EngagementModule {}
