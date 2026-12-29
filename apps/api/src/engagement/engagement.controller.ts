import {
  Body, Controller, Delete, Get, Headers, HttpCode, Ip, Param, ParseUUIDPipe, Post, Put, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { PUBLIC_READ_THROTTLE } from '../common/throttle.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PageQuery, RecordEvent, type PageQueryInput, type RecordEventInput } from './engagement.dto.js';
import { ListingEventsService } from './listing-events.service.js';
import { ListingStatsService } from './listing-stats.service.js';
import { OptionalUserResolver } from './optional-user.js';
import { ReactionsService } from './reactions.service.js';

const MAX_USER_AGENT = 256;

@ApiTags('engagement')
@Controller()
export class EngagementController {
  constructor(
    private readonly reactions: ReactionsService,
    private readonly events: ListingEventsService,
    private readonly stats: ListingStatsService,
    private readonly optionalUser: OptionalUserResolver,
  ) {}

  @Put('listings/:id/like')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  like(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.reactions.set('like', userId, id, true);
  }

  @Delete('listings/:id/like')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  unlike(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.reactions.set('like', userId, id, false);
  }

  @Put('listings/:id/save')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  save(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.reactions.set('save', userId, id, true);
  }

  @Delete('listings/:id/save')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  unsave(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.reactions.set('save', userId, id, false);
  }

  @Get('me/likes')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  myLikes(@CurrentUserId() userId: string, @Query(new ZodValidationPipe(PageQuery)) page: PageQueryInput) {
    return this.reactions.listMine('like', userId, page);
  }

  @Get('me/saves')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  mySaves(@CurrentUserId() userId: string, @Query(new ZodValidationPipe(PageQuery)) page: PageQueryInput) {
    return this.reactions.listMine('save', userId, page);
  }

  @Get('listings/:id/engagement')
  @Throttle(PUBLIC_READ_THROTTLE)
  @ApiBearerAuth()
  async engagement(@Param('id', ParseUUIDPipe) id: string, @Headers('authorization') authorization?: string) {
    return this.reactions.summary(id, await this.optionalUser.userIdFrom(authorization));
  }

  @Post('listings/:id/events')
  @HttpCode(202)
  @ApiBearerAuth()
  async recordEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(RecordEvent)) body: RecordEventInput,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
    @Headers('authorization') authorization?: string,
  ) {
    const userId = await this.optionalUser.userIdFrom(authorization);
    return this.events.record(id, body.type, { userId, ip, userAgent: userAgent?.slice(0, MAX_USER_AGENT) });
  }

  @Get('listings/:id/stats')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  listingStats(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.stats.forOwner(userId, id);
  }
}
