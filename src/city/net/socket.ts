/**
 * The connection to the game server, opened once and kept: Socket.IO
 * reconnects by itself after a drop. The account, a guest's or one with a
 * name, is known by a token the server issues and this browser keeps.
 */
import { io, type Socket } from "socket.io-client";
import type { ClientToServer, ServerToClient } from "./protocol";

export type GameSocket = Socket<ServerToClient, ClientToServer>;

const TOKEN_KEY = "roma.token.v1";

const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/;

/**
 * Where the game server is, or null when there is none to reach. Set
 * NEXT_PUBLIC_GAME_SERVER for a deployment; in development it is on the
 * machine serving the page. A public page must never try localhost: that is
 * the visitor's own device, and browsers ask them to allow "access to other
 * apps and services on this device" before letting it through.
 */
export function gameServer(): string | null {
  const page = window.location.hostname;
  const set = process.env.NEXT_PUBLIC_GAME_SERVER;
  if (!set)
    return process.env.NODE_ENV === "production" && !LOOPBACK.test(page)
      ? null
      : `http://${page}:3124`;
  try {
    const own = LOOPBACK.test(new URL(set).hostname);
    return own && !LOOPBACK.test(page) ? null : set;
  } catch {
    return null;
  }
}

let socket: GameSocket | null = null;

export function gameSocket(): GameSocket {
  socket ??= io(gameServer() ?? undefined, {
    transports: ["websocket"],
    reconnectionDelayMax: 8000,
  });
  return socket;
}

export function readToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function keepToken(token: string) {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Private browsing: a new guest next visit.
  }
}

export function dropToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Nothing was kept.
  }
}
