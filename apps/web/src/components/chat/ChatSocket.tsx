"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import type { ChatMessage } from "./types";

export interface ReadEvent {
  conversationId: string;
  readerId: string;
  readAt: string;
}

type Listener = {
  message?: (m: ChatMessage) => void;
  read?: (e: ReadEvent) => void;
  /** The socket came back after a drop: fetch what was sent while it was down. */
  resync?: () => void;
};

/** connecting: first attempt still running; down: it failed or dropped, so screens poll. */
export type SocketStatus = "connecting" | "live" | "down";

interface ChatSocketValue {
  /** True while the realtime socket is connected; when false, screens poll every 15 seconds. */
  live: boolean;
  status: SocketStatus;
  userId: string;
  subscribe: (l: Listener) => () => void;
}

const Ctx = createContext<ChatSocketValue | null>(null);

export const POLL_MS = 15_000;

/** Same origin in production (Caddy forwards /socket.io); NEXT_PUBLIC_SOCKET_URL points at the API in development. */
const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || undefined;

async function fetchToken(): Promise<string | null> {
  try {
    const res = await fetch("/session/token", { cache: "no-store", credentials: "same-origin" });
    if (!res.ok) return null;
    const body = (await res.json()) as { token?: string };
    return typeof body.token === "string" ? body.token : null;
  } catch {
    return null;
  }
}

/** Owns one Socket.IO connection to the /chat namespace for the whole inbox and fans events out to subscribers. */
export function ChatSocketProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [status, setStatus] = useState<SocketStatus>("connecting");
  const listeners = useRef(new Set<Listener>());
  const subscribe = useCallback((l: Listener) => {
    listeners.current.add(l);
    return () => void listeners.current.delete(l);
  }, []);

  useEffect(() => {
    let stopped = false;
    let signedOut = false;
    let connectedBefore = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const opts = {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 2_000,
      reconnectionDelayMax: 30_000,
      // Called on every (re)connect so an expired access token is replaced by a fresh one.
      auth: (cb: (data: object) => void) => {
        void fetchToken().then((token) => {
          signedOut = token === null;
          cb({ token: token ?? "" });
        });
      },
    };
    const socket: Socket = SOCKET_URL ? io(`${SOCKET_URL.replace(/\/+$/, "")}/chat`, opts) : io("/chat", opts);
    socket.on("connect", () => {
      if (stopped) return;
      setStatus("live");
      // Polling stops while live, so catch up on anything sent during the gap.
      if (connectedBefore) listeners.current.forEach((l) => l.resync?.());
      connectedBefore = true;
    });
    socket.on("disconnect", (reason) => {
      if (stopped) return;
      setStatus("down");
      // The server drops sockets with a bad token; reconnect manually so auth() fetches a new one.
      // Without a session there is no token to fetch, so stay on polling instead of looping.
      if (reason === "io server disconnect" && !signedOut) retry = setTimeout(() => !stopped && socket.connect(), 5_000);
    });
    socket.on("connect_error", () => !stopped && setStatus("down"));
    socket.on("message", (m: ChatMessage) => listeners.current.forEach((l) => l.message?.(m)));
    socket.on("read", (e: ReadEvent) => listeners.current.forEach((l) => l.read?.(e)));
    return () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);

  const value = useMemo(() => ({ live: status === "live", status, userId, subscribe }), [status, userId, subscribe]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useChatSocket(): ChatSocketValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useChatSocket must be used inside ChatSocketProvider");
  return v;
}
