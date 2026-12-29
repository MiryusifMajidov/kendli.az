import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatGateway } from './chat.gateway.js';

const NOW = new Date('2026-12-10T10:00:00Z').getTime();

function make(status: 'ok' | 'blocked' | 'gone' = 'ok', epoch: string | null = null) {
  const redis = { get: async (key: string) => (key.startsWith('auth:epoch:') ? epoch : status) };
  const jwt = { verifyAsync: vi.fn(async () => ({ sub: 'u1', exp: NOW / 1000 + 60 })) };
  const realtime = { disconnectUser: vi.fn() };
  const gateway = new ChatGateway(jwt as never, realtime as never, {} as never, {} as never, redis as never);
  const listeners = new Map<string, () => void>();
  const socket = {
    id: 's1', connected: true, data: {}, handshake: { auth: { token: 't' } },
    join: vi.fn(), disconnect: vi.fn(), once: (event: string, fn: () => void) => listeners.set(event, fn),
  };
  return { gateway, jwt, realtime, socket, listeners };
}

describe('ChatGateway', () => {
  beforeEach(() => void vi.useFakeTimers({ now: NOW }));
  afterEach(() => void vi.useRealTimers());

  it('closes the socket when its token expires', async () => {
    const { gateway, socket } = make();
    await gateway.handleConnection(socket as never);
    expect(socket.join).toHaveBeenCalledWith('user:u1');
    vi.advanceTimersByTime(59_000);
    expect(socket.disconnect).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('drops the expiry timer when the client leaves first', async () => {
    const { gateway, socket, listeners } = make();
    await gateway.handleConnection(socket as never);
    listeners.get('disconnect')!();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['blocked', 'gone'] as const)('refuses a %s account', async (status) => {
    const { gateway, socket } = make(status);
    await gateway.handleConnection(socket as never);
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('refuses a token issued before the user signed out everywhere', async () => {
    const { gateway, socket } = make('ok', '1');
    await gateway.handleConnection(socket as never);
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('closes open sockets when all sessions of the user end', () => {
    const { gateway, realtime } = make();
    gateway.onSessionsEnded({ userId: 'u1' });
    expect(realtime.disconnectUser).toHaveBeenCalledWith('u1');
  });
});
