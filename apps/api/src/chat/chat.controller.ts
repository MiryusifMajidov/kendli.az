import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthGuard, CurrentUserId } from '../auth/auth.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { BlocksService } from './blocks.service.js';
import {
  CreateConversation, MessagesQuery, SendMessage,
  type CreateConversationInput, type MessagesQueryInput, type SendMessageInput,
} from './chat.dto.js';
import { ChatService } from './chat.service.js';

@ApiTags('chat')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller()
export class ChatController {
  constructor(private readonly chat: ChatService, private readonly blocks: BlocksService) {}

  @Post('conversations')
  start(@CurrentUserId() userId: string, @Body(new ZodValidationPipe(CreateConversation)) body: CreateConversationInput) {
    return this.chat.startConversation(userId, body.listingId);
  }

  @Get('conversations')
  list(@CurrentUserId() userId: string) {
    return this.chat.listConversations(userId);
  }

  @Get('conversations/:id')
  one(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.chat.getConversation(userId, id);
  }

  @Get('conversations/:id/messages')
  messages(
    @CurrentUserId() userId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query(new ZodValidationPipe(MessagesQuery)) q: MessagesQueryInput,
  ) {
    return this.chat.listMessages(userId, id, q.cursor);
  }

  @Post('conversations/:id/messages')
  send(
    @CurrentUserId() userId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(SendMessage)) body: SendMessageInput,
  ) {
    return this.chat.sendMessage(userId, id, body);
  }

  @Post('conversations/:id/read')
  @HttpCode(200)
  read(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.chat.markRead(userId, id);
  }

  @Post('users/:id/block')
  @HttpCode(200)
  block(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.blocks.block(userId, id);
  }

  @Delete('users/:id/block')
  unblock(@CurrentUserId() userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.blocks.unblock(userId, id);
  }

  @Get('me/chat/unread-count')
  unread(@CurrentUserId() userId: string) {
    return this.chat.unreadTotal(userId);
  }
}
