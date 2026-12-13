import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import {
  InboxQuery, PrefBody, PushTokenBody, PushTokenParam,
  type InboxQueryInput, type PrefInput, type PushTokenInput,
} from './notifications.dto.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('me')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('notifications')
  inbox(@CurrentUserId() userId: string, @Query(new ZodValidationPipe(InboxQuery)) q: InboxQueryInput) {
    return this.notifications.inbox(userId, q);
  }

  @Post('notifications/read-all')
  @HttpCode(200)
  readAll(@CurrentUserId() userId: string) {
    return this.notifications.markAllRead(userId);
  }

  @Post('notifications/:id/read')
  @HttpCode(200)
  read(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.notifications.markRead(userId, id);
  }

  @Put('push-tokens')
  savePushToken(@CurrentUserId() userId: string, @Body(new ZodValidationPipe(PushTokenBody)) body: PushTokenInput) {
    return this.notifications.savePushToken(userId, body);
  }

  @Delete('push-tokens/:token')
  deletePushToken(@CurrentUserId() userId: string, @Param('token', new ZodValidationPipe(PushTokenParam)) token: string) {
    return this.notifications.deletePushToken(userId, token);
  }

  @Get('notification-prefs')
  prefs(@CurrentUserId() userId: string) {
    return this.notifications.prefs(userId);
  }

  @Put('notification-prefs')
  setPref(@CurrentUserId() userId: string, @Body(new ZodValidationPipe(PrefBody)) body: PrefInput) {
    return this.notifications.setPref(userId, body);
  }

  @Get('inbox-counts')
  inboxCounts(@CurrentUserId() userId: string) {
    return this.notifications.inboxCounts(userId);
  }
}
