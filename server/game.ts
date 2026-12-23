/**
 * The game: players, the city's instances, and the clock that runs them.
 *
 * Each player's life is held here and changed only by the rules
 * (src/city/life/model.ts), with the context worked out from where the
 * server last saw the player, never from what the browser claims about it.
 * Players are spread across instances of the city (copies sharing one clock)
 * of at most INSTANCE_CAPACITY each; they see and chat with those in theirs.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { worldTime } from "../src/city/life/clock";
import { contextAt } from "../src/city/life/context";
import {
  apply,
  type Character,
  type DaySummary,
  type Event,
  endDay,
  type Life,
  newLife,
  readLife,
  tick,
} from "../src/city/life/model";
import { placeById } from "../src/city/life/places";
import { destinationById } from "../src/city/life/travel";
import {
  CHAT_GAP,
  CHAT_MAX,
  type ChatLine,
  type ClientToServer,
  type LifeEvent,
  type Move,
  type PublicPlayer,
  SEE_RADIUS,
  type Seen,
  type ServerToClient,
  SNAPSHOT_RATE,
} from "../src/city/net/protocol";
import { FIRST_HOUR, LAST_HOUR } from "../src/city/world/sun";
import type { Db } from "./db";
import { wheatIndex } from "./world";

type Sock = Socket<ClientToServer, ServerToClient>;

/** Faster than anyone runs, with room for a fall or a missed packet. */
const MAX_SPEED = 9;
const SLACK = 4;
/** After the server moves a player, how long their old position is ignored. */
const GRACE_MS = 4000;
const SAVE_EVERY_MS = 10_000;
const CHAT_KEEP = 30;
const NAMES = ["Roma", "Roma II", "Roma III", "Roma IV", "Roma V", "Roma VI"];

type Instance = {
  id: string;
  name: string;
  players: Set<Player>;
  chat: ChatLine[];
};

type Player = {
  account: string;
  socket: Sock;
  /** For others to know them by, this visit. */
  publicId: string;
  life: Life | null;
  lifeId: string | null;
  /** Ledger entries up to this one are in the database. */
  savedEntry: number;
  dirty: boolean;
  instance: Instance | null;
  pos: Move & { at: number };
  /** Moved by the server: ignore positions until the browser is there too. */
  grace: { x: number; z: number; until: number } | null;
  asleep: boolean;
  lastChat: number;
};

const hash = (token: string) =>
  createHash("sha256").update(token).digest("base64url");

const finite = (...xs: unknown[]) =>
  xs.every((x) => typeof x === "number" && Number.isFinite(x));

/** A character from the browser, checked: anything odd is refused. */
function readCharacter(c: unknown): Character | null {
  const ch = c as Character;
  if (!ch || typeof ch !== "object") return null;
  const name = typeof ch.name === "string" ? clean(ch.name).slice(0, 40) : "";
  const origin =
    typeof ch.origin === "string" ? clean(ch.origin).slice(0, 40) : "";
  if (name.length < 2 || !origin) return null;
  if (ch.sex !== "male" && ch.sex !== "female") return null;
  if (!Number.isInteger(ch.skin) || ch.skin < 0 || ch.skin > 5) return null;
  if (typeof ch.hair !== "string" || !/^Hair_[A-Za-z]{1,20}$/.test(ch.hair))
    return null;
  if (
    typeof ch.hairColor !== "string" ||
    !/^#[0-9a-fA-F]{6}$/.test(ch.hairColor)
  )
    return null;
  return {
    name,
    sex: ch.sex,
    skin: ch.skin,
    hair: ch.hair,
    hairColor: ch.hairColor,
    origin,
  };
}

/** Plain text on one line: no control characters, no runs of spaces. */
function clean(s: string) {
  return s
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toEvent(e: Event): LifeEvent {
  return { text: e.text, amount: e.amount };
}

export function startGame(
  io: Server<ClientToServer, ServerToClient>,
  db: Db,
  opts: { epoch: number; capacity: number },
) {
  const { epoch, capacity } = opts;
  const instances: Instance[] = [];
  const byAccount = new Map<string, Player>();
  let lastDay = worldTime(Date.now(), epoch).day;
  let chatId = 0;

  const now = () => worldTime(Date.now(), epoch);

  function publicOf(p: Player): PublicPlayer {
    const c = p.life?.character;
    return {
      id: p.publicId,
      name: c?.name ?? "A stranger",
      look: {
        sex: c?.sex ?? "male",
        skin: c?.skin ?? 1,
        hair: c?.hair ?? "Hair_SimpleParted",
        hairColor: c?.hairColor ?? "#2b1d14",
      },
    };
  }

  /** The fullest instance with room, so players meet; a new one when all are full. */
  function assign(): Instance {
    const open = instances
      .filter((i) => i.players.size < capacity)
      .sort((a, b) => b.players.size - a.players.size);
    if (open[0]) return open[0];
    const n = instances.length;
    const made: Instance = {
      id: randomUUID().slice(0, 8),
      name: NAMES[n] ?? `Roma ${n + 1}`,
      players: new Set(),
      chat: [],
    };
    instances.push(made);
    return made;
  }

  async function save(p: Player) {
    if (!p.life || !p.lifeId || !p.dirty) return;
    p.dirty = false;
    const life = { ...p.life, at: { x: p.pos.x, z: p.pos.z, yaw: p.pos.yaw } };
    const entries = life.ledger.filter((e) => e.id > p.savedEntry);
    try {
      await db.saveLife(p.account, p.lifeId, life, entries);
      p.savedEntry = Math.max(p.savedEntry, ...entries.map((e) => e.id));
    } catch (e) {
      p.dirty = true;
      console.error("save failed", e);
    }
  }

  function setLife(p: Player, life: Life, send = true) {
    p.life = life;
    p.dirty = true;
    if (send) p.socket.emit("life", life);
  }

  function teleport(
    p: Player,
    at: { x: number; z: number; yaw: number; y?: number },
  ) {
    p.pos = { ...p.pos, x: at.x, z: at.z, yaw: at.yaw, at: Date.now() };
    p.grace = { x: at.x, z: at.z, until: Date.now() + GRACE_MS };
    p.socket.emit("teleport", at);
  }

  function leaveInstance(p: Player) {
    const inst = p.instance;
    if (!inst) return;
    inst.players.delete(p);
    p.instance = null;
    p.asleep = false;
    p.socket.leave(`i:${inst.id}`);
    io.to(`i:${inst.id}`).emit("left", p.publicId);
    // Keep the first instance; let empty extra ones go.
    if (inst.players.size === 0 && instances.indexOf(inst) > 0)
      instances.splice(instances.indexOf(inst), 1);
  }

  /** Dawn: everyone in the city wakes on the next day, at home or not. */
  function nightfall(day: number) {
    for (const inst of instances) {
      for (const p of inst.players) {
        if (!p.life) continue;
        const room = p.life.room ? placeById(p.life.room.id) : null;
        const { life, summary } = endDay(p.life, {
          day,
          firstHour: FIRST_HOUR,
          home: p.asleep,
        });
        setLife(p, life);
        p.socket.emit("night", summary);
        if (p.asleep) {
          p.asleep = false;
          p.socket.emit("asleep", false);
        }
        if (room && life.room)
          teleport(p, { x: room.x, z: room.z, yaw: room.yaw + Math.PI });
      }
    }
  }

  /** A life back after time away: the nights missed pass at once. */
  function catchUp(life: Life): { life: Life; summary: DaySummary | null } {
    const t = now();
    if (life.day >= t.day)
      return { life: { ...life, hour: t.hour }, summary: null };
    // Slept at home if the rent was paid for the night.
    const home = !!life.room && life.room.until > t.day - 1;
    const woke = endDay(life, { day: t.day - 1, firstHour: t.hour, home });
    return { life: { ...woke.life, hour: t.hour }, summary: woke.summary };
  }

  // The clock: needs each second, dawn each day, snapshots ten times a second.
  let ticks = 0;
  const loop = setInterval(() => {
    const t = now();
    if (t.day !== lastDay) {
      nightfall(lastDay);
      lastDay = t.day;
    }
    ticks++;
    if (ticks % SNAPSHOT_RATE === 0) {
      const hours = 1 / 60;
      for (const inst of instances) {
        for (const p of inst.players) {
          if (!p.life) continue;
          p.life = tick(p.life, hours, t.hour, p.asleep);
          p.dirty = true;
          p.socket.emit(
            "needs",
            Math.round(p.life.hunger * 10) / 10,
            Math.round(p.life.energy * 10) / 10,
          );
        }
      }
    }
    const stamp = Date.now();
    for (const inst of instances) {
      const all = [...inst.players];
      for (const p of all) {
        const seen: Seen[] = [];
        for (const o of all) {
          if (o === p) continue;
          if (Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) > SEE_RADIUS)
            continue;
          const r = (v: number) => Math.round(v * 100) / 100;
          seen.push([
            o.publicId,
            r(o.pos.x),
            r(o.pos.y),
            r(o.pos.z),
            r(o.pos.yaw),
            r(o.pos.speed),
            o.pos.flags,
          ]);
        }
        p.socket.volatile.emit("snapshot", stamp, seen);
      }
    }
  }, 1000 / SNAPSHOT_RATE);

  const saver = setInterval(() => {
    for (const p of byAccount.values()) void save(p);
  }, SAVE_EVERY_MS);

  io.on("connection", (socket: Sock) => {
    let me: Player | null = null;

    socket.on("hello", async (token, reply) => {
      if (typeof reply !== "function") return;
      try {
        let account =
          typeof token === "string" && token.length < 100
            ? await db.playerByToken(hash(token))
            : null;
        let issued = token as string;
        if (!account) {
          issued = randomBytes(32).toString("base64url");
          account = randomUUID();
          await db.createPlayer(account, hash(issued));
        }
        // One browser at a time per account: the older one is let go.
        const before = byAccount.get(account);
        if (before) {
          leaveInstance(before);
          await save(before);
          before.socket.disconnect(true);
        }
        const stored = await db.loadLife(account);
        const life = stored ? readLife(stored.life) : null;
        me = {
          account,
          socket,
          publicId: randomUUID().slice(0, 8),
          life,
          lifeId: life ? (stored?.lifeId ?? null) : null,
          savedEntry: life ? Math.max(0, ...life.ledger.map((e) => e.id)) : 0,
          dirty: false,
          instance: null,
          pos: {
            x: life?.at.x ?? 0,
            y: 0,
            z: life?.at.z ?? 0,
            yaw: life?.at.yaw ?? 0,
            speed: 0,
            flags: 0,
            at: Date.now(),
          },
          grace: null,
          asleep: false,
          lastChat: 0,
        };
        byAccount.set(account, me);
        reply({ token: issued, life, epoch, now: Date.now() });
      } catch (e) {
        console.error("hello failed", e);
        socket.disconnect(true);
      }
    });

    socket.on("create", async (character, reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p) return reply({ ok: false, reason: "Not signed in" });
      if (p.life)
        return reply({ ok: false, reason: "You already have a life" });
      const ch = readCharacter(character);
      if (!ch) return reply({ ok: false, reason: "That character won't do" });
      const start = placeById("start");
      const at = start
        ? { x: start.x, z: start.z, yaw: start.yaw }
        : { x: 0, z: 0, yaw: 0 };
      const t = now();
      p.lifeId = randomUUID();
      p.savedEntry = 0;
      p.pos = { ...p.pos, ...at, at: Date.now() };
      const life = newLife(ch, at, t);
      setLife(p, life, false);
      await save(p);
      reply({ ok: true, data: life });
    });

    socket.on("enter", async (reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p?.life) return reply({ ok: false, reason: "No life to live" });
      if (p.instance) leaveInstance(p);
      const caught = catchUp(p.life);
      setLife(p, caught.life, false);
      const inst = assign();
      inst.players.add(p);
      p.instance = inst;
      socket.join(`i:${inst.id}`);
      const at =
        caught.summary && p.life.room ? placeById(p.life.room.id) : null;
      p.pos = {
        ...p.pos,
        x: at?.x ?? p.life.at.x,
        z: at?.z ?? p.life.at.z,
        at: Date.now(),
      };
      p.grace = { x: p.pos.x, z: p.pos.z, until: Date.now() + GRACE_MS };
      socket.to(`i:${inst.id}`).emit("joined", publicOf(p));
      reply({
        ok: true,
        data: {
          instance: {
            id: inst.id,
            name: inst.name,
            players: inst.players.size,
            capacity,
          },
          you: publicOf(p),
          roster: [...inst.players].filter((o) => o !== p).map(publicOf),
          life: { ...p.life, at: { x: p.pos.x, z: p.pos.z, yaw: p.pos.yaw } },
          summary: caught.summary,
          chat: inst.chat,
        },
      });
    });

    socket.on("leave", () => {
      if (!me) return;
      leaveInstance(me);
      void save(me);
    });

    socket.on("forget", async (reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p) return reply({ ok: false, reason: "Not signed in" });
      leaveInstance(p);
      await db.forgetLife(p.account);
      p.life = null;
      p.lifeId = null;
      p.dirty = false;
      reply({ ok: true });
    });

    socket.on("move", (m) => {
      const p = me;
      if (!p?.instance || !m || typeof m !== "object") return;
      if (!finite(m.x, m.y, m.z, m.yaw, m.speed, m.flags)) return;
      if (p.asleep) return;
      const t = Date.now();
      if (p.grace) {
        // Moved by the server: wait until the browser has caught up.
        if (Math.hypot(m.x - p.grace.x, m.z - p.grace.z) > 30) {
          if (t > p.grace.until)
            teleport(p, { x: p.grace.x, z: p.grace.z, yaw: p.pos.yaw });
          return;
        }
        p.grace = null;
      } else {
        const dt = (t - p.pos.at) / 1000;
        const far = Math.hypot(m.x - p.pos.x, m.z - p.pos.z);
        if (far > MAX_SPEED * dt + SLACK) {
          // Too far too fast: back to where they were.
          teleport(p, p.pos);
          return;
        }
      }
      p.pos = {
        x: m.x,
        y: m.y,
        z: m.z,
        yaw: m.yaw,
        speed: Math.min(Math.abs(m.speed), 20),
        flags: m.flags & 0xff,
        at: t,
      };
    });

    /** Apply an action in the player's server-side context. */
    function act(
      p: Player,
      action: Parameters<ClientToServer["act"]>[0],
      extra?: Partial<ReturnType<typeof contextAt>>,
    ) {
      if (!p.life) return { ok: false as const, reason: "No life" };
      const ctx = {
        ...contextAt(p.life, p.pos.x, p.pos.z, now(), wheatIndex(now().day)),
        ...extra,
      };
      return apply(p.life, action, ctx);
    }

    socket.on("act", (action, reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p?.life || !p.instance)
        return reply({ ok: false, reason: "Not in the city" });
      if (!action || typeof action !== "object" || action.type === "travel")
        return reply({ ok: false, reason: "No" });
      const result = act(p, action);
      if (!result.ok) return reply(result);
      setLife(p, result.life);
      socket.emit("events", result.events.map(toEvent));
      if (result.events.some((e) => e.endDay)) {
        // To bed: asleep until dawn, which comes for the whole city at once.
        p.asleep = true;
        socket.emit("asleep", true);
      }
      void save(p);
      reply({ ok: true });
    });

    socket.on("travel", (to, mode, reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p?.life || !p.instance)
        return reply({ ok: false, reason: "Not in the city" });
      if (typeof to !== "string" || (mode !== "foot" && mode !== "litter"))
        return reply({ ok: false, reason: "No" });
      const d = destinationById(p.life, to);
      if (!d) return reply({ ok: false, reason: "Nowhere to go" });
      const result = act(
        p,
        { type: "travel", mode },
        {
          travel: {
            to,
            metres: Math.hypot(d.x - p.pos.x, d.z - p.pos.z),
            lastHour: LAST_HOUR,
          },
        },
      );
      if (!result.ok) return reply(result);
      // The city's clock is everyone's: the way costs hunger and rest, not time.
      const hours = result.events.find((e) => e.travel)?.travel?.hours ?? 0;
      setLife(p, tick(result.life, hours, now().hour));
      socket.emit("events", result.events.map(toEvent));
      teleport(p, { x: d.x, z: d.z, yaw: d.yaw, y: d.y });
      void save(p);
      reply({ ok: true });
    });

    socket.on("wake", () => {
      if (!me?.asleep) return;
      me.asleep = false;
      socket.emit("asleep", false);
    });

    socket.on("chat", (raw) => {
      const p = me;
      if (!p?.instance || !p.life || typeof raw !== "string") return;
      const t = Date.now();
      if (t - p.lastChat < CHAT_GAP) return;
      const text = clean(raw).slice(0, CHAT_MAX);
      if (!text) return;
      p.lastChat = t;
      const line: ChatLine = {
        id: ++chatId,
        from: p.publicId,
        name: p.life.character.name,
        text,
        at: t,
      };
      const inst = p.instance;
      inst.chat = [...inst.chat, line].slice(-CHAT_KEEP);
      io.to(`i:${inst.id}`).emit("chat", line);
    });

    socket.on("disconnect", () => {
      const p = me;
      if (!p) return;
      leaveInstance(p);
      if (byAccount.get(p.account) === p) byAccount.delete(p.account);
      void save(p);
    });
  });

  return {
    instances,
    async stop() {
      clearInterval(loop);
      clearInterval(saver);
      await Promise.all([...byAccount.values()].map((p) => save(p)));
    },
  };
}
