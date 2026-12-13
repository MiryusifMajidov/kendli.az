import { Module } from '@nestjs/common';
import { BlocksService } from './blocks.service.js';
import { ChatController } from './chat.controller.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatRateLimiter } from './chat-rate-limiter.service.js';
import { ChatRealtime } from './chat-realtime.service.js';
import { ChatService } from './chat.service.js';

@Module({
  controllers: [ChatController],
  providers: [ChatService, BlocksService, ChatRealtime, ChatRateLimiter, ChatGateway],
  exports: [ChatService, BlocksService],
})
export class ChatModule {}
