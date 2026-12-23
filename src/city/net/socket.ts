/**
 * The connection to the game server, opened once and kept: Socket.IO
 * reconnects by itself after a drop. The account is a guest's, known by a
 * token the server issues and this browser keeps.
 */
import { io, type Socket } from "socket.io-client";
import type { ClientToServer, ServerToClient } from "./protocol";

export type GameSocket = Socket<ServerToClient, ClientToServer>;

const TOKEN_KEY = "roma.token.v1";

/** Where the game server is: set NEXT_PUBLIC_GAME_SERVER for a deployment. */
export const GAME_SERVER =
  process.env.NEXT_PUBLIC_GAME_SERVER ?? "http://localhost:3124";

let socket: GameSocket | null = null;

export function gameSocket(): GameSocket {
  socket ??= io(GAME_SERVER, {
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
