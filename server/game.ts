/**
 * The game: players, the city's instances, and the clock that runs them.
 *
 * Each player's life is held here and changed only by the rules
 * (src/city/life/model.ts), with the context worked out from where the
 * server last saw the player, never from what the browser claims about it.
 * Players are spread across instances of the city (copies sharing one clock)
 * of at most INSTANCE_CAPACITY each; they see and chat with those in theirs.
 */
import { randomUUID } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { type VenueId, venueAbout, venueIn } from "../src/city/arena/venues";
import { floorHint } from "../src/city/artifact/plan";
import { AIR_SPEED } from "../src/city/balloon/place";
import { inBaths, MENDS, poolAt } from "../src/city/baths/plan";
import { inCircus, outsideCircus } from "../src/city/circus/place";
import {
  BANDAGE_HEALS,
  type Bag,
  blowOf,
  emptyBag,
  hand,
  softened,
} from "../src/city/crime/kit";
import {
  DODGE_GAP_S,
  DODGE_S,
  HARDEST,
  isMove,
  MOVES,
  type MoveId,
  OPENED_S,
} from "../src/city/crime/moves";
import {
  BEATEN_TO,
  BLEEDS_S,
  BLOW_REACH,
  CARRIED_S,
  COMES_ROUND,
  cellSeconds,
  DAILY,
  DOWN_S,
  deathTakes,
  FAIR_S,
  FIGHT_S,
  fades,
  HEAL_AFTER_S,
  HEALS,
  HEALTH,
  HEAT,
  hotter,
  justice,
  LINGER_S,
  leaves,
  PEACE_S,
  REACH,
  RECOVERS,
  REST_S,
  ROB_S,
  ROBBED_MOST,
  SAFE,
  SLIPS,
  STRANGER_BLOW,
  STREET_BLOW,
  slain,
  TAKE_BACK_S,
  TIMES,
  WAKES_WITH,
  WATCH_BLOW,
} from "../src/city/crime/rules";
import { CELL_REACH, cellSpot, freeSpot } from "../src/city/crime/station";
import {
  type Catch,
  FULL,
  howMany,
  NO_FISH,
  withFish,
} from "../src/city/fish/rules";
import { homeStart, inHome } from "../src/city/homes/plan";
import { worldTime } from "../src/city/life/clock";
import { contextAt } from "../src/city/life/context";
import {
  apply,
  type Character,
  canRide,
  type DaySummary,
  type Event,
  endDay,
  type Life,
  newLife,
  pay,
  raced,
  readLife,
  steal,
  tick,
} from "../src/city/life/model";
import { placeById } from "../src/city/life/places";
import {
  destinationById,
  cityStop as destinationInCity,
} from "../src/city/life/travel";
import {
  type BlowEnd,
  type Brawl,
  CHAT_GAP,
  CHAT_MAX,
  type ChatLine,
  type ClientToServer,
  FAR_EVERY_MS,
  FLAG,
  type LifeEvent,
  type Move,
  NEAR_MOST,
  NEAR_RATE,
  PASSWORD_MAX,
  PASSWORD_MIN,
  type PublicPlayer,
  SEE_RADIUS,
  type ServerToClient,
  USERNAME,
} from "../src/city/net/protocol";
import { NEAR_REACH, packFar, packNear } from "../src/city/net/wire";
import {
  ACROSS,
  atStart,
  FLOATS_AT,
  swims,
  toWorld,
} from "../src/city/swim/place";
import {
  type Entry,
  enterHeat,
  follow as followRace,
  laneOf,
  nextHeat,
  ORDINAL,
  placeAfter,
} from "../src/city/swim/race";
import {
  type Goods,
  heldOf,
  loaded,
  loadOf,
  WARE_IDS,
  withWare,
} from "../src/city/trade/wares";
import { FIRST_HOUR, LAST_HOUR } from "../src/city/world/sun";
import {
  checkPassword,
  hashPassword,
  hashRecoveryCode,
  hashToken,
  limiter,
  newRecoveryCode,
  newToken,
} from "./accounts";
import type { Db } from "./db";
import { noSport, type Sport, sports } from "./play";
import { priceIndex } from "./world";

type Sock = Socket<ClientToServer, ServerToClient>;

/** Faster than anyone runs, with room for a fall or a missed packet. */
const MAX_SPEED = 9;
/** And than any horse, for those who have one (GALLOP, src/city/ride/horse.ts). */
const MAX_RIDE = 27;
/** Blows may come this much sooner than they can be struck: only the network. */
const EARLY = 0.8;
/** And than the balloon, with the wind behind it. */
const MAX_AIR = AIR_SPEED * 1.3;
const SLACK = 4;
/** After the server moves a player, how long their old position is ignored. */
const BRAWLS: Brawl[] = [
  "hit",
  "kill",
  "hurt",
  "hurtheavy",
  "hurtguard",
  "watch",
  "watchguard",
  "guard",
  "fell",
  "ram",
  "ramkill",
];
const GRACE_MS = 4000;
/** Hunger and rest are sent this often, seconds. */
const NEEDS_EVERY = 5;
/** Who is nearest is worked out each second; the full list goes every two. */
const FULL_EVERY = 2;
/** Someone already followed is kept until another is this much nearer. */
const KEEP_NEAR = 0.85;
/** Someone who has stood still this long has likely left the room: let be. */
const AWAY_MS = 45_000;
const SAVE_EVERY_MS = 10_000;
const CHAT_KEEP = 30;
const NAMES = ["Rome", "Rome II", "Rome III", "Rome IV", "Rome V", "Rome VI"];

type Instance = {
  id: string;
  name: string;
  players: Set<Player>;
  chat: ChatLine[];
};

type Player = {
  account: string;
  /** The hash of the token this browser came with. */
  session: string;
  username: string | null;
  /** In the database: a visitor is only written down once they have a life. */
  stored: boolean;
  socket: Sock;
  /** For others to know them by, this visit. */
  publicId: string;
  /** Their number in this instance, for the packed messages. */
  n: number;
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
  /** At a show: out of the others' sight, and they out of theirs. */
  watching: VenueId | null;
  lastChat: number;
  /** In the cells until then, ms. */
  cellUntil: number;
  /** When they last moved, last did wrong, and last had a hand in a purse. */
  movedAt: number;
  crimeAt: number;
  busyUntil: number;
  /** When they were last robbed, and how often this day. */
  robbed: { at: number; day: number; times: number };
  /** What they have of other players', by account, while it can be got back. */
  took: Map<string, Stolen>;
  health: number;
  /** When they were last struck, and last struck someone. */
  hurtAt: number;
  struckAt: number;
  /** What that blow was. On guard now; and no guard until, and out of a
   * blow's way until then, ms. */
  struckBy: MoveId;
  guard: boolean;
  openTo: number;
  dodgedAt: number;
  /** Whom they have struck, by account: when, and whether they began it. */
  fought: Map<string, { at: number; began: boolean }>;
  /** Blows at passers-by since the last one died; and when one last hit back. */
  beat: number;
  mauledAt: number;
  /** Gone in the middle of a fight: done when the body goes too. */
  lingers: Promise<void> | null;
  /** Beaten by the watch: dead by then, unless they keep still; 0 if not. */
  bleeds: number;
  /** Dead in the street: where they will wake. */
  wakes: { x: number; z: number; yaw: number } | null;
  /** The swimming race they are in. */
  race: Entry | null;
  /** Whatever else they are playing at (play.ts). */
  sport: Sport;
  /** Goes up each time their place or bearing changes. */
  rev: number;
  /** The players this one is following, with the rev last sent of each. */
  near: Map<Player, number>;
  /** Those whose name and looks this browser has been told. */
  told: Set<string>;
  /** When the map's dots are next due. */
  farAt: number;
};

/** A name as typed, or null if it can't be one. */
function readUsername(raw: unknown) {
  const name = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return USERNAME.test(name) ? name : null;
}

const goodPassword = (raw: unknown): raw is string =>
  typeof raw === "string" &&
  raw.length >= PASSWORD_MIN &&
  raw.length <= PASSWORD_MAX;

const MINUTE = 60_000;
const TOO_MANY = "Too many tries: wait ten minutes";
const TROUBLE = "Something went wrong: try again";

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
  const face = ch.face ?? 0;
  if (!Number.isInteger(face) || face < 0 || face > 9) return null;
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
    face,
    hair: ch.hair,
    hairColor: ch.hairColor,
    origin,
  };
}

/** What one player has taken from another, and until when it can be got back. */
type Stolen = {
  amount: number;
  bread: number;
  bag: Bag;
  fish: Catch;
  goods: Goods;
  until: number;
};

/** All of it but the money, from the thief to its owner: what is left of it. */
function handBack(thief: Life, owner: Life, stolen: Stolen) {
  const bread = Math.min(stolen.bread, thief.bread);
  const things = hand(thief.kit, owner.kit, stolen.bag);
  const fish = stolen.fish.map((n, i) => Math.min(n, thief.fish[i])) as Catch;
  const goods: Goods = {};
  let left = thief.goods;
  for (const id of WARE_IDS) {
    const n = Math.min(heldOf(stolen.goods, id), heldOf(left, id));
    if (n < 1) continue;
    goods[id] = n;
    left = withWare(left, id, -n);
  }
  return {
    any:
      bread > 0 ||
      !emptyBag(things.moved) ||
      howMany(fish) > 0 ||
      loadOf(goods) > 0,
    thief: {
      ...thief,
      bread: thief.bread - bread,
      kit: things.from,
      fish: thief.fish.map((n, i) => n - fish[i]) as Catch,
      goods: left,
    },
    owner: {
      ...owner,
      bread: owner.bread + bread,
      kit: things.to,
      fish: joined(owner.fish, fish),
      goods: loaded(owner.goods, goods),
    },
  };
}

/** Both strings of fish on one, as far as it goes. */
function joined(a: Life["fish"], b: Life["fish"]) {
  let all = a;
  b.forEach((n, i) => {
    for (let k = 0; k < n && howMany(all) < FULL; k++) all = withFish(all, i);
  });
  return all;
}

/** Plain text on one line: no control characters, no runs of spaces. */
function clean(s: string) {
  return s
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The ledger is for the database: the browser has no use for it. */
const forBrowser = (life: Life): Life => ({ ...life, ledger: [] });

function toEvent(e: Event): LifeEvent {
  return { text: e.text, amount: e.amount, bad: e.bad };
}

/** The street by a place that can't be begun in, if (x, z) is in one. */
function outOf(x: number, z: number) {
  const b = inBaths(x, z);
  if (b) return destinationInCity(`landmark:${b.id}`);
  return inCircus(x, z) ? outsideCircus() : null;
}

export function startGame(
  io: Server<ClientToServer, ServerToClient>,
  db: Db,
  opts: { epoch: number; capacity: number; trustProxy: boolean },
) {
  const { epoch, capacity, trustProxy } = opts;
  const triesByAddress = limiter(20, 10 * MINUTE);
  const triesByName = limiter(10, 10 * MINUTE);
  const livesByAddress = limiter(30, 60 * MINUTE);
  const instances: Instance[] = [];
  const byAccount = new Map<string, Player>();
  let lastDay = worldTime(Date.now(), epoch).day;
  let chatId = 0;

  const now = () => worldTime(Date.now(), epoch);

  function publicOf(p: Player): PublicPlayer {
    const c = p.life?.character;
    return {
      id: p.publicId,
      n: p.n,
      name: c?.name ?? "A stranger",
      look: {
        sex: c?.sex ?? "male",
        skin: c?.skin ?? 1,
        face: c?.face ?? 0,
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
      name: NAMES[n] ?? `Rome ${n + 1}`,
      players: new Set(),
      chat: [],
    };
    instances.push(made);
    return made;
  }

  /** The browser's address: behind a load balancer, the one it added. */
  function addressOf(socket: Sock) {
    const via = socket.handshake.headers["x-forwarded-for"];
    const last = trustProxy
      ? String(via ?? "")
          .split(",")
          .at(-1)
      : "";
    return last?.trim() || socket.handshake.address;
  }

  /**
   * Saves under way, by account, one after another: a player back a moment
   * after leaving must be read after they are written, and the server must
   * not close before the last one is done.
   */
  const saving = new Map<string, Promise<void>>();
  function save(p: Player) {
    const done = (saving.get(p.account) ?? Promise.resolve()).then(() =>
      write(p),
    );
    saving.set(p.account, done);
    void done.then(() => {
      if (saving.get(p.account) === done) saving.delete(p.account);
    });
    return done;
  }

  async function write(p: Player) {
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
    // Nothing against them any more: the count begins again.
    p.life = life.heat > 0 || !life.kills ? life : { ...life, kills: 0 };
    p.dirty = true;
    if (send) p.socket.emit("life", forBrowser(p.life));
  }

  function teleport(
    p: Player,
    at: { x: number; z: number; yaw: number; y?: number },
  ) {
    const y = at.y ?? Math.max(0, p.pos.y);
    p.pos = { ...p.pos, x: at.x, y, z: at.z, yaw: at.yaw, at: Date.now() };
    p.race = null;
    sport.stop(p);
    p.rev++;
    p.grace = { x: at.x, z: at.z, until: Date.now() + GRACE_MS };
    p.socket.emit("teleport", at);
  }

  function leaveInstance(p: Player) {
    const inst = p.instance;
    if (!inst) return;
    sport.stop(p);
    inst.players.delete(p);
    // Gone while lying dead: at home when they come back.
    if (p.wakes) p.pos = { ...p.pos, ...p.wakes, at: Date.now() };
    p.wakes = null;
    p.instance = null;
    p.asleep = false;
    p.watching = null;
    p.socket.leave(`i:${inst.id}`);
    p.socket.leave(`s:${inst.id}`);
    p.near.clear();
    for (const o of inst.players) {
      o.near.delete(p);
      // They may come back under another number.
      o.told.delete(p.publicId);
    }
    io.to(`i:${inst.id}`).emit("population", inst.players.size);
    // Keep the first instance; let empty extra ones go.
    if (inst.players.size === 0 && instances.indexOf(inst) > 0)
      instances.splice(instances.indexOf(inst), 1);
  }

  const sport = sports<Player>({
    now,
    setLife,
    teleport,
    hindered(p) {
      if (p.asleep || p.cellUntil > Date.now() || p.wakes || p.bleeds > 0)
        return "Not now";
      if (p.life && p.life.heat > 0) return "Lose the watch first";
      if (p.life?.carrying || p.life?.basket) return "Finish your work first";
      return p.pos.flags & FLAG.riding ? "Get down first" : null;
    },
  });

  /** Dawn: everyone in the city wakes on the next day, at home or not. */
  function nightfall(day: number) {
    for (const inst of instances) {
      for (const p of inst.players) {
        if (!p.life) continue;
        const own = p.asleep && inHome(p.pos.x, p.pos.z);
        const room = p.life.room ? placeById(p.life.room.id) : null;
        const { life, summary } = endDay(p.life, {
          day,
          firstHour: FIRST_HOUR,
          home: p.asleep,
          own,
        });
        settled(p);
        setLife(p, life);
        p.socket.emit("night", summary);
        if (p.asleep) {
          p.asleep = false;
          p.socket.emit("asleep", false);
        }
        // Nights in the cells are spent in the cells.
        if (life.jail > Date.now()) continue;
        // Up beside their own bed; or at the door of the room they rent.
        if (own) teleport(p, homeStart());
        else if (room && life.room && !p.sport.air?.on)
          teleport(p, { x: room.x, z: room.z, yaw: room.yaw + Math.PI });
      }
    }
  }

  /** A life back after time away: the nights missed pass at once. */
  function catchUp(life: Life): { life: Life; summary: DaySummary | null } {
    const t = now();
    if (life.day >= t.day)
      return { life: { ...life, hour: t.hour }, summary: null };
    // Everyone has a home to have slept in.
    const woke = endDay(life, {
      day: t.day - 1,
      firstHour: t.hour,
      home: true,
      own: true,
    });
    return { life: { ...woke.life, hour: t.hour }, summary: woke.summary };
  }

  /** The smallest number no one in the instance has. */
  function freeNumber(inst: Instance) {
    const taken = new Set([...inst.players].map((p) => p.n));
    let n = 0;
    while (taken.has(n)) n++;
    return n;
  }

  const apart = (a: Player, b: Player) =>
    Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);

  const watchers = (at: VenueId | null) => {
    let n = 0;
    for (const inst of instances)
      for (const p of inst.players) if (p.watching === at) n++;
    return n;
  };

  /**
   * Into the Colosseum or the Circus, or out again. Inside, the show runs in
   * the browser alone: the server sends only how many are watching.
   */
  function gate(p: Player, inst: Instance) {
    // Passing over in the balloon is not going in.
    const inside = p.sport.air?.on
      ? null
      : (venueIn(p.pos.x, p.pos.z)?.id ?? null);
    if (inside === p.watching) return;
    p.watching = inside;
    if (inside) {
      p.near.clear();
      p.socket.leave(`s:${inst.id}`);
      const none = { t: Date.now(), full: true, players: [] };
      p.socket.emit("near", packNear(none, p.pos));
      p.socket.emit("far", packFar([]));
      p.socket.emit("watching", watchers(p.watching));
    } else {
      p.socket.join(`s:${inst.id}`);
      p.socket.emit("watching", null);
    }
    p.farAt = inside ? Date.now() + FAR_EVERY_MS : 0;
  }

  /** What a thief took is theirs for good: those robbed are told. */
  function settled(p: Player) {
    for (const account of p.took.keys())
      byAccount.get(account)?.socket.emit("thief", p.publicId, "", 0);
    p.took.clear();
  }

  /** The watch's interest in a wanted player, a second on. */
  function cool(p: Player, at: number) {
    const life = p.life;
    if (!life || life.heat <= 0) return;
    const chased = (p.pos.flags & FLAG.chased) !== 0;
    let heat: number = life.heat;
    if (!chased && at - p.crimeAt > HEAT.calm * 1000)
      heat = Math.max(0, heat - fades(heat));
    const got = life.loot;
    const next = { ...life, heat, loot: heat > 0 ? got : 0 };
    // The browser only shows whole stars: tell it when one comes or goes.
    setLife(p, next, leaves(heat) !== leaves(life.heat));
    if (heat > 0) return;
    settled(p);
    p.socket.emit("events", [
      {
        text:
          got > 0
            ? `You lost the watch: ${got} denarii are yours`
            : "You lost the watch",
      },
    ]);
  }

  /** Robbed or killed just now: to be left in peace a while. */
  function left(o: Player) {
    const day = now().day;
    const again = o.robbed.day === day ? o.robbed.times : 0;
    o.robbed = { at: Date.now(), day, times: again + 1 };
  }

  /**
   * Robbed: all that `o` carries, to `p`. It is loot, which `o` can take back
   * for a while and the watch would return.
   */
  function strip(p: Player, o: Player, lost: string, gained: string) {
    if (!p.life || !o.life) return null;
    const t = now();
    const sum = o.life.denarii;
    const bread = o.life.bread;
    const given = hand(o.life.kit, p.life.kit);
    const string = o.life.fish;
    const { goods } = o.life;
    if (
      sum < 1 &&
      bread < 1 &&
      emptyBag(given.moved) &&
      howMany(string) < 1 &&
      loadOf(goods) < 1
    )
      return null;
    const poorer = sum > 0 ? pay(o.life, t, -sum, lost) : o.life;
    setLife(o, {
      ...poorer,
      bread: 0,
      loot: 0,
      kit: given.from,
      fish: NO_FISH,
      goods: {},
    });
    // Whatever they had of others' is gone from them too.
    settled(o);
    const richer = sum > 0 ? pay(p.life, t, sum, gained) : p.life;
    setLife(p, {
      ...richer,
      bread: richer.bread + bread,
      fish: joined(richer.fish, string),
      goods: loaded(richer.goods, goods),
      kit: given.to,
      loot: richer.loot + sum,
    });
    const had = p.took.get(o.account);
    p.took.set(o.account, {
      amount: (had?.amount ?? 0) + sum,
      bread: (had?.bread ?? 0) + bread,
      bag: given.moved,
      fish: string,
      goods,
      until: Date.now() + TAKE_BACK_S * 1000,
    });
    o.socket.emit("thief", p.publicId, p.life.character.name, TAKE_BACK_S);
    return { sum, bread };
  }

  /** `o` has something of `p`'s, or struck them first just now. */
  function owes(o: Player, p: Player) {
    const t = Date.now();
    const debt = o.took.get(p.account);
    if (debt && debt.until > t) return true;
    const f = o.fought.get(p.account);
    return !!f?.began && t - f.at < FAIR_S * 1000;
  }

  /** Hurt, dead, or hitting out, just now. */
  const fighting = (p: Player) =>
    !!p.wakes || Date.now() - Math.max(p.hurtAt, p.struckAt) < FIGHT_S * 1000;

  /** Killed by no player: a share of the purse is gone, and they are dead. */
  function perish(p: Player, by: string) {
    if (!p.life || !p.instance) return;
    // What was other players' is theirs again first.
    giveBack(p, "dead");
    const sum = deathTakes(p.life.denarii);
    if (sum > 0)
      setLife(
        p,
        pay(p.life, now(), -sum, `Lost: killed by ${by.toLowerCase()}`),
      );
    seenFalling(p);
    die(p, by, sum);
  }

  /** Those near see them go down. */
  function seenFalling(p: Player) {
    for (const q of p.instance?.players ?? [])
      if (q.near.has(p))
        q.socket.emit("blow", "", p.publicId, 0, null, "quick", "hit");
  }

  /** What `p` has of other players' goes back to those still in the city. */
  function giveBack(p: Player, end: "caught" | "dead" = "caught") {
    if (!p.life) return;
    const dead = end === "dead";
    for (const [account, stolen] of p.took) {
      const o = byAccount.get(account);
      if (!o?.life || !p.life) continue;
      const back = Math.min(stolen.amount, p.life.denarii);
      const given = handBack(p.life, o.life, stolen);
      if (back < 1 && !given.any) continue;
      const from =
        back > 0
          ? pay(
              given.thief,
              now(),
              -back,
              dead ? "Returned to its owner" : "Taken by the city watch",
            )
          : given.thief;
      setLife(p, { ...from, loot: Math.max(0, from.loot - back) });
      setLife(
        o,
        back > 0
          ? pay(
              given.owner,
              now(),
              back,
              dead
                ? "Returned: the thief is dead"
                : "Returned by the city watch",
            )
          : given.owner,
      );
      o.socket.emit("events", [
        {
          text: `${dead ? "Your thief is dead" : "The watch caught your thief"}: your things are back`,
          amount: back || undefined,
        },
      ]);
      void save(o);
    }
    settled(p);
  }

  /** Three stars: left for dead, the loot taken off them, and no more said. */
  function beat(p: Player) {
    if (!p.life) return;
    giveBack(p);
    const loot = Math.min(p.life.loot, p.life.denarii);
    const poorer =
      loot > 0 ? pay(p.life, now(), -loot, "Taken by the city watch") : p.life;
    setLife(p, {
      ...poorer,
      heat: 0,
      loot: 0,
      horse: p.life.horse && !p.life.horseStolen,
      horseStolen: false,
    });
    p.bleeds = Date.now() + BLEEDS_S * 1000;
    p.socket.emit("beaten", BLEEDS_S);
    seenFalling(p);
    void save(p);
  }

  /** One or two stars, and down: weapons gone, and off to the cells. */
  function arrest(p: Player) {
    if (!p.life) return;
    const seconds = cellSeconds(p.life.heat);
    giveBack(p);
    const t = now();
    const done = apply(
      p.life,
      { type: "caught" },
      contextAt(p.life, p.pos.x, p.pos.z, t, priceIndex(t.day)),
    );
    if (!done.ok) return;
    const until = Date.now() + (CARRIED_S + seconds) * 1000;
    setLife(p, { ...done.life, carrying: false, basket: null, jail: until });
    p.cellUntil = until;
    p.socket.emit("downed", CARRIED_S);
    seenFalling(p);
    p.socket.emit("events", done.events.map(toEvent));
    setTimeout(() => {
      if (p.life?.jail !== until || !p.instance) return;
      p.health = Math.max(p.health, COMES_ROUND);
      p.socket.emit("health", p.health);
      lockUp(p);
    }, CARRIED_S * 1000);
    void save(p);
  }

  /** Into a cell, for as long as their life says. */
  function lockUp(p: Player) {
    if (!p.life) return;
    p.cellUntil = p.life.jail;
    const cell = cellSpot(p.n);
    if (cell) teleport(p, cell);
    p.socket.emit("cells", Math.ceil((p.life.jail - Date.now()) / 1000));
  }

  /** Time served: out of the door. */
  function release(p: Player) {
    if (!p.life) return;
    setLife(p, { ...p.life, jail: 0 });
    p.cellUntil = 0;
    const out = freeSpot();
    if (out) teleport(p, out);
    p.socket.emit("cells", 0);
    p.socket.emit("events", [{ text: "Time served: you are free" }]);
    void save(p);
  }

  /** The seconds after a beating: still, they mend; else they die of it. */
  function bleed(p: Player, t: number) {
    if (p.wakes) {
      p.bleeds = 0;
      return;
    }
    if (
      p.health < SAFE &&
      t - Math.max(p.movedAt, p.struckAt, p.hurtAt) > 900
    ) {
      p.health = Math.min(HEALTH, p.health + RECOVERS);
      p.socket.emit("health", p.health);
    }
    if (p.health >= SAFE) {
      p.bleeds = 0;
      p.hurtAt = t;
      p.socket.emit("beaten", 0);
    } else if (t > p.bleeds) {
      p.bleeds = 0;
      p.health = 0;
      p.socket.emit("health", 0);
      p.socket.emit("beaten", 0);
      perish(p, "Your wounds");
    }
  }

  /** Among passers-by, whom only `p`'s own browser sees. */
  function brawl(p: Player, what: Brawl): string | null {
    if (!p.life || !p.instance) return "Not in the city";
    const t = Date.now();
    if (p.cellUntil > t || p.asleep || p.watching) return "";
    if (
      what === "hurt" ||
      what === "hurtheavy" ||
      what === "hurtguard" ||
      what === "watch" ||
      what === "watchguard"
    ) {
      const watch = what === "watch" || what === "watchguard";
      const times =
        what === "watch"
          ? 1
          : TIMES[what === "watchguard" ? "hurtguard" : what];
      // Several of the watch can be at it at once.
      if (t - p.mauledAt < (watch ? 180 : 500)) return "";
      if (watch && (p.life.heat <= 0 || p.bleeds > 0)) return "";
      p.mauledAt = t;
      p.hurtAt = t;
      const law = watch ? justice(p.life.heat) : null;
      const blow = softened(
        p.life.kit,
        (watch ? WATCH_BLOW : STRANGER_BLOW) * times,
      );
      const least = law === "beating" ? Math.min(p.health, BEATEN_TO) : 0;
      p.health = Math.max(least, p.health - blow);
      p.socket.emit("health", p.health);
      if (law === "beating" && p.health <= BEATEN_TO) beat(p);
      else if (p.health > 0) return null;
      else if (law === "jail") arrest(p);
      else perish(p, watch ? "The city watch" : "A passer-by");
      return null;
    }
    if (what === "ram" || what === "ramkill") {
      // Whoever has a horse has just been on it; there is no purse in it.
      if (!p.life.horse) return "";
      p.crimeAt = t;
      setLife(p, {
        ...p.life,
        ...(what === "ramkill"
          ? slain(p.life)
          : { heat: hotter(p.life.heat, HEAT.struck) }),
      });
      return null;
    }
    // From the saddle is well enough; not from a boat or a balloon.
    if (p.pos.flags & FLAG.riding && p.pos.flags & FLAG.sitting) return "";
    if (p.life.carrying || p.life.basket) return "Your hands are full";
    if (floorHint(p.pos.x, p.pos.z) !== undefined) return "Not in here";
    if (swims(p.pos.y)) return "Not in the water";
    if (t - p.struckAt < MOVES.quick.gap * EARLY * 1000) return "";
    // No one falls to the first blow, unless a horse was there before it.
    if (
      what === "kill" &&
      !p.life.horse &&
      p.beat + 1 <
        Math.ceil(HEALTH / (blowOf(p.life.kit) * STREET_BLOW * HARDEST) - 0.01)
    )
      return "";
    p.struckAt = t;
    p.struckBy = "quick";
    p.movedAt = t;
    p.crimeAt = t;
    p.beat = what === "kill" ? 0 : p.beat + 1;
    for (const q of p.instance.players)
      if (q.near.has(p))
        q.socket.emit(
          "blow",
          p.publicId,
          "",
          1,
          p.life.kit.weapon,
          "quick",
          "hit",
        );
    const wanted =
      what === "kill" || what === "fell"
        ? slain(p.life)
        : {
            heat: hotter(
              p.life.heat,
              what === "guard" ? HEAT.watch : HEAT.struck,
            ),
          };
    if (what !== "kill") {
      setLife(p, { ...p.life, ...wanted });
      return null;
    }
    const sum = Math.min(
      2 + Math.floor(Math.random() * 6),
      Math.max(0, DAILY - p.life.today.stolen),
    );
    const richer =
      sum > 0 ? steal(p.life, now(), sum, "Taken from a dead man") : p.life;
    setLife(p, { ...richer, ...wanted });
    p.socket.emit("events", [
      {
        text:
          sum > 0 ? "Dead. You take their purse" : "Dead, with nothing on them",
        amount: sum || undefined,
      },
    ]);
    return null;
  }

  /** What `o` makes of a blow from `p`. */
  function meets(p: Player, o: Player, move: MoveId, t: number): BlowEnd {
    if (t - o.dodgedAt < DODGE_S * 1000 + 150) return "dodged";
    if (!o.guard || t < o.openTo) return "hit";
    const dx = p.pos.x - o.pos.x;
    const dz = p.pos.z - o.pos.z;
    // No guard behind one's back; and none against a kick.
    if (dx * Math.sin(o.pos.yaw) + dz * Math.cos(o.pos.yaw) < 0) return "hit";
    if (move !== "kick") return "guarded";
    o.openTo = t + OPENED_S * 1000;
    return "hit";
  }

  /** A blow from `p` lands on `o`. */
  function blow(p: Player, o: Player, move: MoveId): BlowEnd {
    if (!p.life || !o.life || !p.instance) return "dodged";
    const t = Date.now();
    const how = meets(p, o, move, t);
    const times =
      how === "dodged" ? 0 : MOVES[move][how === "hit" ? "harm" : "guarded"];
    const fair = owes(o, p);
    p.struckAt = t;
    p.struckBy = move;
    p.movedAt = t;
    // Once they have begun it, it stays begun until the fight has cooled.
    const f = p.fought.get(o.account);
    const began = !fair || (!!f?.began && t - f.at < FAIR_S * 1000);
    p.fought.set(o.account, { at: t, began });
    o.health = Math.max(
      0,
      o.health - softened(o.life.kit, blowOf(p.life.kit) * times),
    );
    o.hurtAt = t;
    if (!fair) {
      p.crimeAt = t;
      setLife(p, {
        ...p.life,
        ...(o.health > 0
          ? { heat: hotter(p.life.heat, HEAT.struck) }
          : slain(p.life)),
      });
    }
    o.socket.emit("health", o.health);
    for (const q of p.instance.players)
      if (q === p || q === o || q.near.has(p) || q.near.has(o))
        q.socket.emit(
          "blow",
          p.publicId,
          o.publicId,
          o.health,
          p.life.kit.weapon,
          move,
          how,
        );
    if (o.health === 0) kill(o, p, fair);
    return how;
  }

  /**
   * Off the fallen: a share of their purse, to `p`. Unless it is `fair` it is
   * loot, as in `strip`.
   */
  function spoils(p: Player, o: Player, fair: boolean) {
    if (!p.life || !o.life) return 0;
    const sum = deathTakes(o.life.denarii);
    if (sum < 1) return 0;
    const t = now();
    const by = p.life.character.name;
    const from = o.life.character.name;
    setLife(o, pay(o.life, t, -sum, `Killed by ${by}`));
    const richer = pay(p.life, t, sum, `Taken from ${from}`);
    setLife(p, { ...richer, loot: richer.loot + (fair ? 0 : sum) });
    if (!fair) {
      const had = p.took.get(o.account);
      p.took.set(o.account, {
        amount: (had?.amount ?? 0) + sum,
        bread: had?.bread ?? 0,
        bag: had?.bag ?? {},
        fish: had?.fish ?? NO_FISH,
        goods: had?.goods ?? {},
        until: Date.now() + TAKE_BACK_S * 1000,
      });
      o.socket.emit("thief", p.publicId, by, TAKE_BACK_S);
    }
    return sum;
  }

  /** `o` is dead: `p` has a share of their purse, and they wake at home. */
  function kill(o: Player, p: Player, fair: boolean) {
    if (!o.life || !p.life) return;
    const from = o.life.character.name;
    // What they had stolen goes back to its owners first, `p` among them.
    giveBack(o, "dead");
    const sum = spoils(p, o, fair);
    die(o, p.life.character.name, sum);
    p.socket.emit("events", [
      {
        text:
          sum > 0
            ? `${from} is dead. You take a share of their purse`
            : `${from} is dead, with nothing worth taking`,
        amount: sum || undefined,
      },
    ]);
    void save(p);
  }

  /** A move in the race: timed here, whatever the browser thinks. */
  function swimOn(p: Player, t: number) {
    if (!p.race || !p.life) return;
    const over = followRace(p.race, p.pos.x, p.pos.z, t);
    if (over === null) return;
    const { heat } = p.race;
    p.race = null;
    if (over === "out") return;
    const place = placeAfter(heat, over);
    const done = raced(p.life, now(), place);
    setLife(p, done.life);
    p.socket.emit("swam", over, place, done.prize);
    if (done.prize > 0)
      p.socket.emit("events", [
        {
          text: `${ORDINAL[place - 1]} in the swimming race`,
          amount: done.prize,
        },
      ]);
    void save(p);
  }

  /** `o` lies dead a moment, and wakes at home. */
  function die(o: Player, by: string, sum: number) {
    if (!o.life) return;
    const at = homeStart();
    settled(o);
    setLife(o, {
      ...o.life,
      carrying: false,
      basket: null,
      horse: false,
      horseStolen: false,
      heat: 0,
      loot: 0,
      hunger: Math.max(o.life.hunger, WAKES_WITH),
      energy: Math.max(o.life.energy, WAKES_WITH),
    });
    left(o);
    o.fought.clear();
    o.bleeds = 0;
    o.cellUntil = Date.now() + DOWN_S * 1000;
    o.wakes = at;
    o.pos = { ...o.pos, flags: o.pos.flags & FLAG.wanted, speed: 0 };
    o.rev++;
    o.socket.emit("died", by, sum, DOWN_S);
    setTimeout(() => {
      if (o.wakes !== at) return;
      o.wakes = null;
      o.health = HEALTH;
      o.socket.emit("health", o.health);
      teleport(o, at);
      void save(o);
    }, DOWN_S * 1000);
    void save(o);
  }

  /** The end of a hand in a purse: `p` had it in `o`'s. */
  function robbery(p: Player, o: Player) {
    if (!p.life || !o.life || !p.instance || p.instance !== o.instance) return;
    const say = (to: Player, text: string, amount?: number, bad = false) =>
      to.socket.emit("events", [{ text, amount, bad }]);
    if (
      apart(p, o) > SLIPS ||
      p.cellUntil > Date.now() ||
      o.cellUntil > Date.now() ||
      o.watching ||
      o.asleep
    ) {
      say(p, `${o.life.character.name} got away from you`, undefined, true);
      say(o, "You kept your purse");
      return;
    }
    const t = now();
    const debt = o.took.get(p.account);
    if (debt && debt.until > Date.now()) {
      // Theirs in the first place.
      const sum = Math.min(debt.amount, o.life.denarii);
      const given = handBack(o.life, p.life, debt);
      o.took.delete(p.account);
      const by = p.life.character.name;
      const from = o.life.character.name;
      const thief = pay(given.thief, t, -sum, `Taken back by ${by}`);
      setLife(o, { ...thief, loot: Math.max(0, thief.loot - sum) });
      setLife(p, pay(given.owner, t, sum, `Taken back from ${from}`));
      say(p, "Your things are back", sum);
      say(o, `${by} took back what was theirs`, -sum, true);
      p.socket.emit("thief", o.publicId, from, 0);
    } else {
      // Someone else's hand was quicker.
      if (Date.now() - o.robbed.at < PEACE_S * 1000)
        return say(p, "Someone has just been in that purse");
      const from = o.life.character.name;
      const by = p.life.character.name;
      const got = strip(p, o, `Robbed by ${by}`, `Taken from ${from}`);
      if (!got) return say(p, "There is nothing in it");
      setLife(p, { ...p.life, heat: hotter(p.life.heat, HEAT.robbed) });
      p.crimeAt = Date.now();
      left(o);
      say(p, `You took all ${from} had. Run!`, got.sum);
      say(o, `${by} robbed you! Catch them to get it back`, -got.sum, true);
    }
    void save(p);
    void save(o);
  }

  /** Why `p` may not rob or strike `o`, if so. */
  function spared(p: Player, o: Player, reach: number): string | null {
    if (!p.life || !o.life) return "No";
    const t = Date.now();
    if (p.pos.flags & FLAG.riding) return "Get off your horse first";
    if (p.life.carrying || p.life.basket) return "Your hands are full";
    if (apart(p, o) > reach + 1.2) return "They are too far off";
    if (o.watching || o.asleep || o.cellUntil > t) return "Not now";
    if (swims(p.pos.y) || swims(o.pos.y)) return "Not in the water";
    const debt = o.took.get(p.account);
    if (debt && debt.until > t) return null;
    // Already fighting: whoever strikes can be struck.
    const f = o.fought.get(p.account);
    if (f && t - f.at < FAIR_S * 1000) return null;
    if (o.pos.flags & FLAG.riding) return "Out of reach, up on that horse";
    if (
      floorHint(p.pos.x, p.pos.z) !== undefined ||
      floorHint(o.pos.x, o.pos.z) !== undefined
    )
      return "Not in here";
    if (o.life.totals.days < 1) return "They are new here: let them be";
    if (t - o.movedAt > AWAY_MS) return "They are away: let them be";
    if (
      t - o.robbed.at < PEACE_S * 1000 ||
      (o.robbed.day === now().day && o.robbed.times >= ROBBED_MOST)
    )
      return "They have been robbed enough today";
    return null;
  }

  /** Work out the nearest others again, and introduce any newcomers. */
  function follow(p: Player, all: Player[]) {
    const close: { o: Player; d: number }[] = [];
    for (const o of all) {
      if (o === p || o.watching) continue;
      const d = apart(o, p);
      if (d <= SEE_RADIUS)
        close.push({ o, d: p.near.has(o) ? d * KEEP_NEAR : d });
    }
    if (close.length > NEAR_MOST) close.sort((a, b) => a.d - b.d);
    const near = new Map<Player, number>();
    for (const { o } of close.slice(0, NEAR_MOST))
      near.set(o, p.near.get(o) ?? -1);
    p.near = near;
    const fresh = [...near.keys()].filter((o) => !p.told.has(o.publicId));
    if (fresh.length === 0) return;
    for (const o of fresh) p.told.add(o.publicId);
    p.socket.emit("who", fresh.map(publicOf));
  }

  /** Where the followed are: those who moved, or all of them when `full`. */
  function sendNear(p: Player, t: number, full: boolean) {
    const moved: Player[] = [];
    for (const [o, sent] of p.near) {
      if ((!full && sent === o.rev) || apart(o, p) > NEAR_REACH) continue;
      moved.push(o);
      p.near.set(o, o.rev);
    }
    if (moved.length === 0 && !full) return;
    const players = moved.map((o) => ({ ...o.pos, n: o.n }));
    p.socket.volatile.emit("near", packNear({ t, full, players }, p.pos));
  }

  /** Everyone not followed, for the map. */
  function sendFar(p: Player, all: Player[]) {
    const rest = all.filter(
      (o) => o !== p && !p.near.has(o) && !o.asleep && !o.watching,
    );
    p.socket.emit(
      "far",
      packFar(rest.map((o) => ({ n: o.n, x: o.pos.x, z: o.pos.z }))),
    );
  }

  // The clock: needs each second, dawn each day, the others' places between.
  let ticks = 0;
  const loop = setInterval(() => {
    const t = now();
    if (t.day !== lastDay) {
      nightfall(lastDay);
      lastDay = t.day;
    }
    ticks++;
    const second = ticks % NEAR_RATE === 0;
    const full = ticks % (NEAR_RATE * FULL_EVERY) === 0;
    const stamp = Date.now();
    // Before anything else goes out: a volatile message is dropped while an
    // earlier one is still being written.
    for (const inst of instances)
      for (const p of inst.players) if (!p.watching) sendNear(p, stamp, full);
    if (second) {
      const hours = 1 / 60;
      for (const inst of instances) {
        for (const p of inst.players) {
          if (!p.life) continue;
          const own = p.asleep && inHome(p.pos.x, p.pos.z);
          p.life = tick(p.life, hours, t.hour, p.asleep, own);
          cool(p, stamp);
          if (p.bleeds > 0) bleed(p, stamp);
          else if (p.life.jail > 0 && stamp >= p.life.jail) release(p);
          else if (
            p.health < HEALTH &&
            !p.wakes &&
            stamp - p.hurtAt > HEAL_AFTER_S * 1000
          ) {
            const bath = poolAt(p.pos.x, p.pos.z) ? MENDS : 0;
            p.health = Math.min(HEALTH, p.health + HEALS + bath);
            p.socket.emit("health", p.health);
          }
          p.dirty = true;
          if (ticks % (NEAR_RATE * NEEDS_EVERY) === 0)
            p.socket.emit(
              "needs",
              Math.round(p.life.hunger * 10) / 10,
              Math.round(p.life.energy * 10) / 10,
            );
        }
      }
    }
    if (second)
      sport.second(
        instances.flatMap((i) => [...i.players]),
        stamp,
      );
    for (const inst of instances) {
      const all = [...inst.players];
      for (const p of all) {
        if (second) gate(p, inst);
        if (!p.watching && (second || p.farAt === 0)) follow(p, all);
        if (stamp < p.farAt) continue;
        p.farAt = stamp + FAR_EVERY_MS;
        if (p.watching) p.socket.emit("watching", watchers(p.watching));
        else sendFar(p, all);
      }
    }
  }, 1000 / NEAR_RATE);

  const saver = setInterval(() => {
    for (const p of byAccount.values()) void save(p);
  }, SAVE_EVERY_MS);

  io.on("connection", (socket: Sock) => {
    let me: Player | null = null;

    let greeted = false;

    socket.on("hello", async (token, reply) => {
      if (typeof reply !== "function" || greeted) return;
      greeted = true;
      try {
        const known =
          typeof token === "string" && token.length < 100
            ? await db.playerByToken(hashToken(token))
            : null;
        const issued = known ? (token as string) : newToken();
        const account = known?.id ?? randomUUID();
        let stored: Awaited<ReturnType<Db["loadLife"]>> = null;
        do {
          // One browser at a time per account: the older one is let go, and
          // its last save (made as it disconnects) waited for.
          const before = byAccount.get(account);
          // Left in the middle of a fight: not back until it is over.
          if (before?.lingers) await before.lingers;
          else if (before) {
            before.socket.emit("replaced");
            before.socket.disconnect(true);
          }
          await saving.get(account);
          stored = known ? await db.loadLife(account) : null;
        } while (byAccount.has(account));
        // Gone again while we looked.
        if (!socket.connected) return;
        const life = stored ? readLife(stored.life) : null;
        me = {
          account,
          session: hashToken(issued),
          username: known?.username ?? null,
          stored: !!known,
          socket,
          publicId: randomUUID().slice(0, 8),
          n: 0,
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
          watching: null,
          cellUntil: 0,
          movedAt: Date.now(),
          crimeAt: 0,
          busyUntil: 0,
          robbed: { at: 0, day: -1, times: 0 },
          took: new Map(),
          health: HEALTH,
          hurtAt: 0,
          struckAt: 0,
          struckBy: "quick",
          guard: false,
          openTo: 0,
          dodgedAt: 0,
          fought: new Map(),
          beat: 0,
          mauledAt: 0,
          lingers: null,
          bleeds: 0,
          wakes: null,
          race: null,
          sport: noSport(),
          lastChat: 0,
          rev: 0,
          near: new Map(),
          told: new Set(),
          farAt: 0,
        };
        byAccount.set(account, me);
        reply({
          token: issued,
          username: me.username,
          life: life && forBrowser(life),
          epoch,
          now: Date.now(),
        });
      } catch (e) {
        console.error("hello failed", e);
        socket.disconnect(true);
      }
    });

    /** Write a visitor down, the first time there is something to keep. */
    async function keep(p: Player) {
      if (p.stored) return;
      await db.createPlayer(p.account, p.session);
      p.stored = true;
    }

    socket.on("register", async (rawName, password, reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p) return reply({ ok: false, reason: "Not connected yet" });
      if (p.username)
        return reply({ ok: false, reason: `You are ${p.username} already` });
      const username = readUsername(rawName);
      if (!username)
        return reply({
          ok: false,
          reason: "A name is 3 to 20 letters, digits or underscores",
        });
      if (!goodPassword(password))
        return reply({
          ok: false,
          reason: `A password needs at least ${PASSWORD_MIN} characters`,
        });
      if (!triesByAddress(addressOf(socket)))
        return reply({ ok: false, reason: TOO_MANY });
      try {
        await keep(p);
        const recovery = newRecoveryCode();
        const done = await db.register(
          p.account,
          username,
          await hashPassword(password),
          hashRecoveryCode(recovery),
        );
        if (!done) return reply({ ok: false, reason: "That name is taken" });
        p.username = username;
        reply({ ok: true, data: { username, recovery } });
      } catch (e) {
        console.error("register failed", e);
        reply({ ok: false, reason: TROUBLE });
      }
    });

    socket.on("login", async (rawName, password, reply) => {
      if (typeof reply !== "function") return;
      const wrong = "That name and password don't match";
      const username = readUsername(rawName);
      if (!username || !goodPassword(password))
        return reply({ ok: false, reason: wrong });
      if (!triesByAddress(addressOf(socket)) || !triesByName(username))
        return reply({ ok: false, reason: TOO_MANY });
      try {
        const found = await db.playerByName(username);
        const right = await checkPassword(
          password,
          found?.passwordHash ?? null,
        );
        if (!found || !right) return reply({ ok: false, reason: wrong });
        const token = newToken();
        await db.addSession(found.id, hashToken(token));
        reply({ ok: true, data: { token } });
      } catch (e) {
        console.error("login failed", e);
        reply({ ok: false, reason: TROUBLE });
      }
    });

    socket.on("recover", async (rawName, code, password, reply) => {
      if (typeof reply !== "function") return;
      const wrong = "That name and recovery code don't match";
      const username = readUsername(rawName);
      if (!username || typeof code !== "string" || code.length > 40)
        return reply({ ok: false, reason: wrong });
      if (!goodPassword(password))
        return reply({
          ok: false,
          reason: `A password needs at least ${PASSWORD_MIN} characters`,
        });
      if (!triesByAddress(addressOf(socket)) || !triesByName(username))
        return reply({ ok: false, reason: TOO_MANY });
      try {
        const recovery = newRecoveryCode();
        const id = await db.recover(username, hashRecoveryCode(code), {
          passwordHash: await hashPassword(password),
          recoveryHash: hashRecoveryCode(recovery),
        });
        if (!id) return reply({ ok: false, reason: wrong });
        // Whoever was in with the old password is out.
        const playing = byAccount.get(id);
        if (playing && playing.socket !== socket) {
          playing.socket.emit("replaced");
          playing.socket.disconnect(true);
        }
        const token = newToken();
        await db.addSession(id, hashToken(token));
        reply({ ok: true, data: { token, recovery } });
      } catch (e) {
        console.error("recover failed", e);
        reply({ ok: false, reason: TROUBLE });
      }
    });

    socket.on("logout", async (reply) => {
      if (typeof reply !== "function") return;
      if (!me) return reply({ ok: false, reason: "Not connected yet" });
      try {
        await db.endSession(me.session);
        reply({ ok: true });
      } catch (e) {
        console.error("logout failed", e);
        reply({ ok: false, reason: TROUBLE });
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
      if (!livesByAddress(addressOf(socket)))
        return reply({ ok: false, reason: "Too many new lives: wait a while" });
      try {
        await keep(p);
      } catch (e) {
        console.error("create failed", e);
        return reply({ ok: false, reason: TROUBLE });
      }
      // Asked twice at once: the first one stands.
      if (p.life)
        return reply({ ok: false, reason: "You already have a life" });
      const { x, z, yaw } = homeStart();
      const at = { x, z, yaw };
      const t = now();
      p.lifeId = randomUUID();
      p.savedEntry = 0;
      p.pos = { ...p.pos, ...at, at: Date.now() };
      const life = newLife(ch, at, t);
      setLife(p, life, false);
      await save(p);
      reply({ ok: true, data: forBrowser(life) });
    });

    socket.on("enter", async (reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p?.life) return reply({ ok: false, reason: "No life to live" });
      if (p.instance) leaveInstance(p);
      const caught = catchUp(p.life);
      setLife(p, caught.life, false);
      const inst = assign();
      p.n = freeNumber(inst);
      inst.players.add(p);
      p.near.clear();
      p.told.clear();
      // The map's first dots with the next tick.
      p.farAt = 0;
      p.instance = inst;
      socket.join(`i:${inst.id}`);
      socket.join(`s:${inst.id}`);
      const at = caught.summary && !p.life.jail ? homeStart() : null;
      // Left under a roof, or on the track: begin again by its door.
      const was = p.life.at;
      const by = at ?? outOf(was.x, was.z) ?? was;
      p.pos = { ...p.pos, x: by.x, z: by.z, at: Date.now() };
      p.grace = { x: p.pos.x, z: p.pos.z, until: Date.now() + GRACE_MS };
      socket.to(`i:${inst.id}`).emit("population", inst.players.size);
      reply({
        ok: true,
        data: {
          instance: {
            id: inst.id,
            name: inst.name,
            players: inst.players.size,
            capacity,
          },
          life: {
            ...forBrowser(p.life),
            at: { x: p.pos.x, z: p.pos.z, yaw: p.pos.yaw },
          },
          summary: caught.summary,
          chat: inst.chat,
        },
      });
      // Still serving time: straight back in; or done with it meanwhile.
      if (p.life.jail > Date.now()) lockUp(p);
      else if (p.life.jail > 0) release(p);
    });

    socket.on("leave", () => {
      if (!me) return;
      // As if the page had been closed, with all that goes with it.
      if (fighting(me)) return void socket.disconnect(true);
      leaveInstance(me);
      void save(me);
    });

    socket.on("forget", async (reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p) return reply({ ok: false, reason: "Not signed in" });
      leaveInstance(p);
      // First, so that no save still to come puts it back.
      p.life = null;
      p.lifeId = null;
      p.dirty = false;
      try {
        await saving.get(p.account);
        await db.forgetLife(p.account);
        reply({ ok: true });
      } catch (e) {
        console.error("forget failed", e);
        reply({ ok: false, reason: TROUBLE });
      }
    });

    socket.on("move", (m) => {
      const p = me;
      if (!p?.instance || !m || typeof m !== "object") return;
      if (!finite(m.x, m.y, m.z, m.yaw, m.speed, m.flags)) return;
      const t = Date.now();
      if (p.asleep) return;
      if (p.cellUntil > t) {
        // A few steps up and down the cell, and no further.
        const cell = p.life?.jail && !p.wakes ? cellSpot(p.n) : null;
        if (!cell || Math.hypot(m.x - cell.x, m.z - cell.z) > CELL_REACH)
          return;
        p.grace = null;
      }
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
        // At a show a player may be taken straight to a seat, and out.
        const shown = () => {
          const at = venueAbout(p.pos.x, p.pos.z);
          return at !== null && at === venueAbout(m.x, m.z);
        };
        const most = p.sport.air?.on
          ? MAX_AIR
          : p.life?.horse
            ? MAX_RIDE
            : MAX_SPEED;
        if (far > most * dt + SLACK && !shown()) {
          // Too far too fast: back to where they were.
          teleport(p, p.pos);
          return;
        }
      }
      let flags = m.flags & 0xff;
      const boating =
        (flags & FLAG.riding) !== 0 && (flags & FLAG.sitting) !== 0;
      if (boating && flags & FLAG.airborne) {
        // In the balloon: told apart from a boat by being off the ground.
        if (!p.sport.air?.on) flags &= ~(FLAG.riding | FLAG.sitting);
      } else if (boating) {
        if (!p.life?.boat) flags &= ~(FLAG.riding | FLAG.sitting);
      } else if (!p.life || !canRide(p.life)) flags &= ~FLAG.riding;
      flags &= ~FLAG.wanted;
      if (p.life && p.life.heat > 0) flags |= FLAG.wanted;
      if (
        Math.abs(m.x - p.pos.x) > 0.02 ||
        Math.abs(m.y - p.pos.y) > 0.02 ||
        Math.abs(m.z - p.pos.z) > 0.02 ||
        Math.abs(m.yaw - p.pos.yaw) > 0.03 ||
        Math.abs(m.speed - p.pos.speed) > 0.1 ||
        flags !== p.pos.flags
      ) {
        p.rev++;
        if (Math.hypot(m.x - p.pos.x, m.z - p.pos.z) > 0.05) p.movedAt = t;
      }
      p.pos = {
        x: m.x,
        y: m.y,
        z: m.z,
        yaw: m.yaw,
        speed: Math.min(Math.abs(m.speed), 25),
        flags,
        at: t,
      };
      if (p.race) swimOn(p, t);
      if (p.sport.drive) sport.moved(p, t);
    });

    socket.on("play", (ask, reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p?.life || !p.instance)
        return reply({ ok: false, reason: "Not in the city" });
      if (!ask || typeof ask !== "object")
        return reply({ ok: false, reason: "No" });
      reply(sport.ask(p, ask));
    });

    socket.on("swim", (reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p?.life || !p.instance)
        return reply({ ok: false, reason: "Not in the city" });
      const no = (reason: string) => reply({ ok: false, reason });
      const t = Date.now();
      if (p.asleep || p.cellUntil > t || p.wakes || p.bleeds > 0)
        return no("Not now");
      if (!atStart(p.pos.x, p.pos.z))
        return no("Put your name down at the jetty");
      if (p.life.heat > 0) return no("Lose the watch first");
      if (p.life.carrying || p.life.basket) return no("Finish your work first");
      if (p.life.energy < 15) return no("Too tired to swim a race: rest first");
      const { heat, start } = nextHeat(t);
      // Players in the same heat each have their own place at the rope.
      const lanes = [...p.instance.players].flatMap((o) =>
        o !== p && o.race?.heat === heat ? [o.race.lane] : [],
      );
      let n = 0;
      while (n < 8 && lanes.includes(laneOf(n))) n++;
      const lane = laneOf(n);
      teleport(p, { ...toWorld(0, lane), yaw: ACROSS, y: FLOATS_AT });
      p.race = enterHeat(heat, start, lane);
      reply({ ok: true, data: { heat, start, lane } });
    });

    /** Apply an action in the player's server-side context. */
    function act(
      p: Player,
      action: Parameters<ClientToServer["act"]>[0],
      extra?: Partial<ReturnType<typeof contextAt>>,
    ) {
      if (!p.life) return { ok: false as const, reason: "No life" };
      const ctx = {
        ...contextAt(p.life, p.pos.x, p.pos.z, now(), priceIndex(now().day)),
        riding: (p.pos.flags & FLAG.riding) !== 0,
        luck: [Math.random(), Math.random()] as [number, number],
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
      // Only the watch says when someone is caught.
      if (action.type === "caught") return reply({ ok: false, reason: "No" });
      const t = Date.now();
      if (p.cellUntil > t)
        return reply({
          ok: false,
          reason: p.wakes ? "You are dead" : "You are in the cells",
        });
      // Done in a moment, and often in a fight: no lying low before it.
      const snatch =
        action.type === "snatchHorse" || action.type === "stealCart";
      const crime =
        snatch || action.type === "pickPocket" || action.type === "stealHorse";
      if (crime) {
        if (p.watching || floorHint(p.pos.x, p.pos.z) !== undefined)
          return reply({ ok: false, reason: "Too many eyes here" });
        // Whoever has just been knocked down can be robbed at once.
        const cold = action.type === "pickPocket" && action.cold === true;
        if (t - p.crimeAt < (cold || snatch ? 1 : REST_S) * 1000)
          return reply({ ok: false, reason: "Too soon: lie low a moment" });
      }
      if (action.type === "bandage" && p.health >= HEALTH)
        return reply({ ok: false, reason: "You are not hurt" });
      const result = act(p, action);
      if (!result.ok) return reply(result);
      if (crime) p.crimeAt = t;
      setLife(p, result.life);
      socket.emit("events", result.events.map(toEvent));
      if (result.events.some((e) => e.endDay)) {
        // To bed: asleep until dawn, which comes for the whole city at once.
        p.asleep = true;
        socket.emit("asleep", true);
      }
      if (action.type === "bandage") {
        p.health = Math.min(HEALTH, p.health + BANDAGE_HEALS);
        socket.emit("health", p.health);
      }
      void save(p);
      reply({ ok: true });
    });

    socket.on("rob", (id, reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p?.life || !p.instance)
        return reply({ ok: false, reason: "Not in the city" });
      const t = Date.now();
      const o = [...p.instance.players].find((q) => q.publicId === id);
      if (!o?.life || o === p) return reply({ ok: false, reason: "No" });
      if (p.busyUntil > t || p.cellUntil > t || p.asleep || p.watching)
        return reply({ ok: false, reason: "Not now" });
      const reason = spared(p, o, REACH);
      if (reason) return reply({ ok: false, reason });
      if (
        o.life.denarii < 1 &&
        o.life.bread < 1 &&
        emptyBag(o.life.kit.bag) &&
        howMany(o.life.fish) < 1 &&
        loadOf(o.life.goods) < 1
      )
        return reply({ ok: false, reason: "They have nothing on them" });
      if (!o.took.has(p.account) && t - p.crimeAt < REST_S * 1000)
        return reply({ ok: false, reason: "Too soon: lie low a moment" });
      p.busyUntil = t + ROB_S * 1000 + 500;
      o.socket.emit("hand", p.life.character.name, ROB_S);
      setTimeout(() => {
        robbery(p, o);
      }, ROB_S * 1000);
      reply({ ok: true });
    });

    socket.on("stance", (how) => {
      const p = me;
      if (!p?.life || !p.instance || p.watching) return;
      const t = Date.now();
      if (how === "dodge") {
        if (t - p.dodgedAt < DODGE_GAP_S * EARLY * 1000) return;
        p.dodgedAt = t;
        p.guard = false;
      } else if (how === "guard" || how === "open") {
        if (p.guard === (how === "guard")) return;
        p.guard = how === "guard";
      } else return;
      for (const q of p.instance.players)
        if (q.near.has(p)) q.socket.volatile.emit("stance", p.publicId, how);
    });

    socket.on("strike", (id, move, reply) => {
      if (typeof reply !== "function" || !isMove(move)) return;
      const p = me;
      if (!p?.life || !p.instance)
        return reply({ ok: false, reason: "Not in the city" });
      const t = Date.now();
      const o = [...p.instance.players].find((q) => q.publicId === id);
      if (!o?.life || o === p) return reply({ ok: false, reason: "No" });
      if (p.cellUntil > t || p.asleep || p.watching)
        return reply({ ok: false, reason: "Not now" });
      // A little early is only the network.
      if (t - p.struckAt < MOVES[p.struckBy].gap * EARLY * 1000)
        return reply({ ok: false, reason: "" });
      const reason = spared(p, o, BLOW_REACH);
      if (reason) return reply({ ok: false, reason });
      const how = blow(p, o, move);
      reply({ ok: true, data: { left: o.health, how } });
    });

    socket.on("brawl", (what, reply) => {
      if (typeof reply !== "function" || !me) return;
      if (!BRAWLS.includes(what)) return;
      const reason = brawl(me, what);
      reply(reason === null ? { ok: true } : { ok: false, reason });
    });

    socket.on("travel", (to, mode, reply) => {
      if (typeof reply !== "function") return;
      const p = me;
      if (!p?.life || !p.instance)
        return reply({ ok: false, reason: "Not in the city" });
      if (typeof to !== "string" || (mode !== "foot" && mode !== "litter"))
        return reply({ ok: false, reason: "No" });
      if (p.cellUntil > Date.now())
        return reply({
          ok: false,
          reason: p.wakes ? "You are dead" : "You are in the cells",
        });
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
      // Just sat down at a show: the loop may not have noticed yet.
      gate(p, p.instance);
      if (p.watching) return;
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
      io.to(`s:${inst.id}`).emit("chat", line);
    });

    socket.on("disconnect", () => {
      const p = me;
      if (!p) return;
      const gone = () => {
        leaveInstance(p);
        if (byAccount.get(p.account) === p) byAccount.delete(p.account);
        void save(p);
      };
      if (!p.instance || !fighting(p)) return gone();
      // No way out of a fight: the body stays where it was a while.
      p.lingers = new Promise((done) => {
        setTimeout(() => {
          gone();
          done();
        }, LINGER_S * 1000);
      });
    });
  });

  return {
    instances,
    async stop() {
      clearInterval(loop);
      clearInterval(saver);
      for (const p of byAccount.values()) void save(p);
      // And those of the players just disconnected.
      await Promise.all(saving.values());
    },
  };
}
