/**
 * What players do for sport, checked and paid for here: driving in the
 * Circus, fighting in the arena, dice in the taverns, fishing, and the
 * baths. The rules themselves are the city's own (src/city/…), the same the
 * browser plays by.
 */
import {
  fightOf,
  judge,
  levelFor,
  readLog,
  TIME,
} from "../src/city/arena/bout";
import { byArena } from "../src/city/arena/place";
import { corner, RING, type RingId } from "../src/city/arena/ring";
import { BOARDS, byPad, padSide } from "../src/city/balloon/place";
import {
  atDoor,
  bathsDoor,
  byBaths,
  inBaths,
  poolAt,
  type RoomId,
  SOAK_S,
} from "../src/city/baths/plan";
import {
  type Entry,
  enterRace,
  followDrive,
  palmFor,
} from "../src/city/circus/drive";
import { byCircus, circusToLocal } from "../src/city/circus/place";
import { OFF, raceAgainst } from "../src/city/circus/race";
import {
  HOUSE,
  HOUSE_S,
  OPEN_S,
  SEATS,
  type Seat,
  STAKES,
  type Table,
  throwAll,
} from "../src/city/dice/rules";
import {
  biteIn,
  FULL,
  HOLDS_S,
  howMany,
  LATE_S,
  whichFish,
} from "../src/city/fish/rules";
import {
  caughtFish,
  drove,
  fought,
  type Life,
  pay,
  soaked,
  washed,
} from "../src/city/life/model";
import { placeAt } from "../src/city/life/places";
import type { Ask, LifeEvent, Told } from "../src/city/net/protocol";
import { groundAt } from "../src/city/world/heightfield";

/** What a player is in the middle of. */
export type Sport = {
  drive: Entry | null;
  fight: { id: number; ring: RingId; level: number; start: number } | null;
  /** When the fish bites, ms; and until when it is on. */
  line: number;
  /** The table they are at. */
  table: string | null;
  /** Where they came into the baths from; and seconds in one water. */
  street: { x: number; z: number; yaw: number } | null;
  soak: { room: RoomId | null; s: number };
  /** The balloon they went up in: in it now, or where they left it. */
  air: { on: boolean; x: number; z: number } | null;
};
export const noSport = (): Sport => ({
  drive: null,
  fight: null,
  line: 0,
  table: null,
  street: null,
  soak: { room: null, s: 0 },
  air: null,
});

/** As much of a player as this needs. */
type Who = {
  life: Life | null;
  publicId: string;
  health: number;
  pos: { x: number; y: number; z: number; yaw: number };
  instance: { id: string } | null;
  sport: Sport;
  socket: {
    emit(what: "events", events: LifeEvent[]): unknown;
    emit(what: "table", table: Table): unknown;
    emit(what: "health", left: number): unknown;
    emit(what: "drove", s: number, place: number, prize: number): unknown;
  };
};

type Yes = { ok: true; data: Told };
type No = { ok: false; reason: string };
const no = (reason: string): No => ({ ok: false, reason });
const yes = (data: Told = {}): Yes => ({ ok: true, data });

export function sports<P extends Who>(city: {
  now: () => { day: number; hour: number };
  setLife: (p: P, life: Life, send?: boolean) => void;
  teleport: (
    p: P,
    at: { x: number; z: number; yaw: number; y?: number },
  ) => void;
  /** Both hands free, and nobody after them. */
  hindered: (p: P) => string | null;
}) {
  const { now, setLife, teleport, hindered } = city;

  /* ------------------------------------------------------------ dice */

  type Board = Table & { players: Map<P, number> };
  const boards = new Map<string, Board>();

  function told(b: Board): Table {
    const seats: Seat[] = [...b.players]
      .filter(([, stake]) => stake > 0)
      .map(([p, stake]) => ({
        id: p.publicId,
        name: p.life?.character.name ?? "A stranger",
        stake,
      }));
    return { seats, at: b.at, last: b.last };
  }
  function tell(b: Board) {
    const t = told(b);
    for (const p of b.players.keys()) p.socket.emit("table", t);
  }
  const atTable = (p: P, key: string) => {
    const place = placeAt(p.pos.x, p.pos.z);
    return place?.kind === "tavern" && key === `${p.instance?.id}/${place.id}`;
  };
  function leaveTable(p: P) {
    const key = p.sport.table;
    p.sport.table = null;
    const b = key ? boards.get(key) : null;
    if (!b || !key) return;
    b.players.delete(p);
    if (b.players.size === 0) boards.delete(key);
    else {
      if (![...b.players.values()].some((n) => n > 0)) b.at = 0;
      tell(b);
    }
  }
  /** The dice are down: whoever has gone, or spent it, is out of it. */
  function settle(key: string, b: Board) {
    const seats: Seat[] = [];
    const by = new Map<string, P>();
    for (const [p, stake] of b.players) {
      if (stake <= 0) continue;
      b.players.set(p, 0);
      const has = Math.min(stake, Math.floor(p.life?.denarii ?? 0));
      if (!p.life || has < 1 || !atTable(p, key)) continue;
      by.set(p.publicId, p);
      seats.push({ id: p.publicId, name: p.life.character.name, stake: has });
    }
    b.at = 0;
    if (seats.length === 1)
      seats.push({ id: "house", name: HOUSE, stake: seats[0].stake });
    if (seats.length > 1) {
      const { thrown, winner } = throwAll(seats, Math.random);
      for (const t of thrown) {
        const p = by.get(t.id);
        if (p?.life && t.won !== 0)
          setLife(
            p,
            pay(
              p.life,
              now(),
              t.won,
              t.won > 0 ? "Won at dice" : "Lost at dice",
            ),
          );
      }
      b.last = { at: Date.now(), thrown, winner };
    }
    tell(b);
  }

  /* ----------------------------------------------------- a second on */

  /** The tables, and those in the baths, once a second. */
  function second(players: Iterable<P>, stamp: number) {
    for (const [key, b] of boards) {
      for (const p of [...b.players.keys()])
        if (!atTable(p, key)) leaveTable(p);
      if (b.at && stamp >= b.at) settle(key, b);
    }
    for (const p of players) {
      if (!p.life) continue;
      const room = poolAt(p.pos.x, p.pos.z);
      const s = p.sport.soak;
      if (room !== s.room) p.sport.soak = { room, s: 0 };
      if (!room) continue;
      p.sport.soak.s++;
      setLife(p, soaked(p.life), false);
      if (p.sport.soak.s !== SOAK_S) continue;
      const { life, fresh } = washed(p.life, room);
      setLife(p, life);
      if (fresh)
        p.socket.emit("events", [
          { text: "Cold, warm and hot: you feel like new" },
        ]);
    }
  }

  /** Each move of a player's: how their race goes. */
  function moved(p: P, at: number) {
    const e = p.sport.drive;
    if (!e || !p.life) return;
    const l = circusToLocal(p.pos.x, p.pos.z);
    const over = followDrive(e, l[0], l[1], at);
    if (over === null) return;
    p.sport.drive = null;
    if (over === "out") return;
    const place = palmFor(raceAgainst(e.id, e.mine), over);
    const { life, prize } = drove(p.life, now(), place);
    setLife(p, life);
    p.socket.emit("drove", over - OFF, place, prize);
  }

  function ask(p: P, a: Ask): Yes | No {
    if (!p.life) return no("Not in the city");
    const t = Date.now();
    const sport = p.sport;
    const tired = p.life.energy < 15;
    switch (a.do) {
      case "drive": {
        const why = hindered(p);
        if (why) return no(why);
        if (!byCircus(p.pos.x, p.pos.z))
          return no("The teams are kept at the Circus Maximus");
        if (tired) return no("Too tired to hold four horses: rest first");
        const e = enterRace(t);
        sport.drive = e;
        sport.fight = null;
        return yes({ id: e.id, mine: e.mine, start: e.start });
      }
      case "fight": {
        const why = hindered(p);
        if (why) return no(why);
        const { x, z } = p.pos;
        const school = a.ring === "school";
        if (school ? !RING.school.on(x, z) : !byArena(x, z))
          return no(
            school ? "Practice is on the school's sand" : "Go to the Colosseum",
          );
        if (!school && !p.life.arms.trained)
          return no("Train at the gladiators' school first");
        if (tired) return no("Too tired to fight: rest first");
        const fight = {
          id: Math.floor(t / 1000),
          ring: a.ring,
          level: school ? 0 : levelFor(p.life.arms.won),
          start: t,
        };
        // Which puts an end to anything else.
        teleport(p, corner(RING[a.ring]));
        sport.fight = fight;
        return yes({ id: fight.id, level: fight.level, start: fight.start });
      }
      case "fought": {
        const f = sport.fight;
        sport.fight = null;
        const log = readLog(a.log);
        if (!f || !log) return no("There was no fight");
        const lasted = (t - f.start) / 1000;
        const s = judge(fightOf(f.id, f.level), log, TIME);
        // Not before it can have happened.
        if (s.over === null || lasted < s.over - 1) return no("No");
        const { life, prize } = fought(p.life, now(), f.level, s.won);
        setLife(p, life);
        return yes({ won: s.won, prize });
      }
      case "baths": {
        const { x, z } = p.pos;
        if (inBaths(x, z)) {
          if (!atDoor(x, z)) return no("The way out is by the door");
          const out = sport.street;
          if (!out) return no("Which way did you come?");
          teleport(p, { ...out, yaw: out.yaw + Math.PI });
          return yes();
        }
        const b = byBaths(x, z);
        if (!b) return no("There are no baths here");
        const why = hindered(p);
        if (why) return no(why);
        sport.street = { x, z, yaw: p.pos.yaw };
        teleport(p, bathsDoor(b));
        return yes();
      }
      case "balloon": {
        const { x, y, z } = p.pos;
        const air = sport.air;
        if (a.go === "up") {
          const why = hindered(p);
          if (why) return no(why);
          const left = air && Math.hypot(x - air.x, z - air.z) < BOARDS + 3;
          if (!byPad(x, z, 3) && !left)
            return no("The balloon is beside the museum");
          sport.air = { on: true, x, z };
          return yes();
        }
        if (!air?.on) return no("You are not in the balloon");
        if (a.go === "back") {
          sport.air = null;
          teleport(p, padSide());
          return yes();
        }
        // The last position sent may be a moment old: only not from the sky.
        if (y > groundAt(x, z) + 30) return no("Come down first");
        sport.air = { on: false, x, z };
        return yes();
      }
      case "table": {
        leaveTable(p);
        if (a.sit !== true) return yes();
        const place = placeAt(p.pos.x, p.pos.z);
        if (place?.kind !== "tavern") return no("Dice are for the tavern");
        const why = hindered(p);
        if (why) return no(why);
        const key = `${p.instance?.id}/${place.id}`;
        const b = boards.get(key) ?? {
          seats: [],
          at: 0,
          last: null,
          players: new Map<P, number>(),
        };
        if (b.players.size >= SEATS) return no("The table is full");
        boards.set(key, b);
        b.players.set(p, 0);
        sport.table = key;
        tell(b);
        return yes();
      }
      case "stake": {
        const b = sport.table ? boards.get(sport.table) : null;
        if (!b || !sport.table || !atTable(p, sport.table))
          return no("Come up to the table first");
        const why = hindered(p);
        if (why) return no(why);
        if (!STAKES.some((n) => n === a.amount)) return no("No");
        if (p.life.denarii < a.amount) return no("You don't have that much");
        b.players.set(p, a.amount);
        // Others at the table are given time to join in.
        if (!b.at) b.at = t + (b.players.size > 1 ? OPEN_S : HOUSE_S) * 1000;
        tell(b);
        return yes();
      }
      case "cast": {
        const why = hindered(p);
        if (why) return no(why);
        const kind = placeAt(p.pos.x, p.pos.z)?.kind;
        if (kind !== "fishing" && kind !== "boats")
          return no("The fish are off the quay and the landings");
        if (howMany(p.life.fish) >= FULL)
          return no("Your string is full: sell your fish first");
        sport.line = t + biteIn(Math.random()) * 1000;
        return yes({ bite: sport.line });
      }
      case "pull": {
        const on = sport.line;
        sport.line = 0;
        const late = t - on;
        if (!on || late < -200 || late > (HOLDS_S + LATE_S) * 1000)
          return yes({ fish: null });
        const fish = whichFish(Math.random());
        setLife(p, caughtFish(p.life, fish));
        return yes({ fish });
      }
      case "quit":
        sport.drive = null;
        sport.fight = null;
        sport.line = 0;
        return yes();
      default:
        return no("No");
    }
  }

  return {
    ask,
    moved,
    second,
    /** Moved off, dead, or gone: out of everything. */
    stop(p: P) {
      p.sport.drive = null;
      p.sport.fight = null;
      p.sport.line = 0;
      p.sport.air = null;
      leaveTable(p);
    },
  };
}
