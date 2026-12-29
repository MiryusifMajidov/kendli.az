import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SkipThrottle } from '@nestjs/throttler';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayInit, SubscribeMessage, WebSocketGateway,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import type { AccessClaims } from '../auth/tokens.service.js';
import { TypingPayload } from './chat.dto.js';
import { shouldForwardTyping } from './chat.rules.js';
import { ChatRealtime, userRoom } from './chat-realtime.service.js';
import { ChatService } from './chat.service.js';

interface ChatSocketData {
  userId?: string;
  /** conversationId -> epoch ms of the last forwarded typing ping. */
  typingAt?: Map<string, number>;
}

// The HTTP limiter finds no address on a socket and would count all users together; typing is limited per conversation below.
@SkipThrottle()
@WebSocketGateway({ namespace: '/chat', path: '/socket.io', cors: { origin: true } })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly realtime: ChatRealtime,
    private readonly chat: ChatService,
  ) {}

  afterInit(ns: Namespace) {
    this.realtime.attach(ns);
  }

  async handleConnection(socket: Socket) {
    const token: unknown = socket.handshake.auth?.token;
    try {
      if (typeof token !== 'string' || !token) throw new Error('missing token');
      const claims = await this.jwt.verifyAsync<AccessClaims>(token);
      (socket.data as ChatSocketData).userId = claims.sub;
      await socket.join(userRoom(claims.sub));
    } catch {
      this.logger.debug(`rejected socket ${socket.id}`);
      socket.disconnect(true);
    }
  }

  @SubscribeMessage('typing')
  async typing(@ConnectedSocket() socket: Socket, @MessageBody() payload: unknown) {
    const data = socket.data as ChatSocketData;
    const parsed = TypingPayload.safeParse(payload);
    if (!data.userId || !parsed.success) return;
    const { conversationId } = parsed.data;
    const typingAt = (data.typingAt ??= new Map());
    const now = Date.now();
    if (!shouldForwardTyping(typingAt.get(conversationId), now)) return;
    typingAt.set(conversationId, now);
    const otherId = await this.chat.reachableCounterpartOf(conversationId, data.userId);
    if (otherId) this.realtime.toUsers([otherId], 'typing', { conversationId, userId: data.userId });
  }
}
