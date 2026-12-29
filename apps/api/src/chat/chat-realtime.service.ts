import { Injectable } from '@nestjs/common';
import type { Namespace } from 'socket.io';

export const userRoom = (userId: string) => `user:${userId}`;

/** Fan-out to connected clients. The gateway attaches its namespace once the socket server is up. */
@Injectable()
export class ChatRealtime {
  private ns: Namespace | null = null;

  attach(ns: Namespace) {
    this.ns = ns;
  }

  /** Closes every open socket of the user. */
  disconnectUser(userId: string) {
    this.ns?.in(userRoom(userId)).disconnectSockets(true);
  }

  toUsers(userIds: string[], event: string, payload: unknown) {
    if (!this.ns) return;
    this.ns.to(userIds.map(userRoom)).emit(event, payload);
  }
}
