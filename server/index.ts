/**
 * The game server: Socket.IO over HTTP, beside the Next.js site (which stays
 * a static page). Run with `pnpm server`.
 *
 * Settings, from the environment:
 * - PORT (3124)
 * - CLIENT_ORIGINS: the sites allowed to connect, comma separated (any, in
 *   development; required in production)
 * - DATABASE_URL, or PGHOST and the rest: PostgreSQL; without either, an
 *   embedded one in server/.data (development only)
 * - TRUST_PROXY: 1 behind a load balancer, which says who is connecting
 * - WORLD_EPOCH: when the world's day 0 began, ISO or ms (a fixed default)
 * - INSTANCE_CAPACITY: players per instance of the city (100)
 */
import { createServer } from "node:http";
import { Server } from "socket.io";
import type { ClientToServer, ServerToClient } from "../src/city/net/protocol";
import { openDb, usesPostgres } from "./db";
import { startGame } from "./game";
import { loadWorld } from "./world";

const PORT = Number(process.env.PORT ?? 3124);
const ORIGINS = (process.env.CLIENT_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim().replace(/\/$/, ""))
  .filter(Boolean);
if (ORIGINS.length === 0 && process.env.NODE_ENV === "production")
  throw new Error("Set CLIENT_ORIGINS to the site's address");
/** 22 December 2026, midnight UTC: the morning of 21 April AD 320. */
const DEFAULT_EPOCH = Date.UTC(2026, 11, 22);

function readEpoch() {
  const raw = process.env.WORLD_EPOCH;
  if (!raw) return DEFAULT_EPOCH;
  const n = Number(raw);
  const t = Number.isFinite(n) ? n : Date.parse(raw);
  if (!Number.isFinite(t)) throw new Error(`Bad WORLD_EPOCH: ${raw}`);
  return t;
}

const started = performance.now();
const places = loadWorld();
const db = await openDb();

const http = createServer((req, res) => {
  // For the load balancer.
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok");
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server<ClientToServer, ServerToClient>(http, {
  // CORS does not cover WebSockets: check where each connection comes from.
  allowRequest: (req, decide) =>
    decide(
      null,
      ORIGINS.length === 0 || ORIGINS.includes(req.headers.origin ?? ""),
    ),
  transports: ["websocket"],
  // Small messages, many of them: no compression for the snapshots.
  perMessageDeflate: false,
  maxHttpBufferSize: 16_000,
});

const game = startGame(io, db, {
  epoch: readEpoch(),
  capacity: Number(process.env.INSTANCE_CAPACITY ?? 100),
  trustProxy: process.env.TRUST_PROXY === "1",
});

http.listen(PORT, () => {
  console.log(
    `Game server on :${PORT} (${places} places, ready in ${Math.round(performance.now() - started)} ms; ${usesPostgres() ? "PostgreSQL" : "embedded PostgreSQL"})`,
  );
});

async function shutdown() {
  console.log("Saving and closing…");
  io.close();
  await game.stop();
  await db.close();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
