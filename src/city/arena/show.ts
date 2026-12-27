/**
 * The fights in the Colosseum, as numbers: one bout after another, all day,
 * between fighters the computer plays. Who fights, and where both are and
 * what they are doing at any moment, looks random but follows from the
 * world's clock alone, so every browser shows the same fight with nothing
 * sent by the server, and someone who walks in half way sees it from there.
 * Pure functions, no three.js.
 *
 * Nobody is killed: a beaten man goes down on a knee, raises a finger to ask
 * for his release, and is always let go (missus).
 *
 * Positions are in the arena's own frame (landmarks/colosseumPlan.ts).
 */
import {
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  type WorldTime,
} from "../life/clock";
import { EMPEROR } from "../names";
import { FIRST_HOUR } from "../world/sun";

/** Real seconds from one bout's start to the next. */
const BOUT = 92;

/** Within a bout: in from the gates, the fight, the end, out again. */
const ENTER = 13;
export const FIRST_BLOW = 16;
const LAST_BLOW = 70;
/** After the last blow: down on a knee, let go, and away. */
const DOWN = 1;
export const VERDICT = 6;
export const AWAY = 9;

export type Kind = "secutor" | "retiarius" | "murmillo" | "thraex";
export type Fighter = { name: string; kind: Kind; skin: number };
type Blow = { at: number; by: 0 | 1; result: "blocked" | "dodged" | "hit" };
export type Bout = {
  /** Which side of the arena each comes in from: the first from -x. */
  fighters: [Fighter, Fighter];
  blows: Blow[];
  winner: 0 | 1;
  /** When the last blow lands. */
  end: number;
  /** Where they drift and how they circle. */
  sway: number[];
};

/** Fighters' names, all from inscriptions and graffiti. */
const NAMES = [
  "Celadus",
  "Crescens",
  "Flamma",
  "Urbicus",
  "Generosus",
  "Astyanax",
  "Kalendio",
  "Pugnax",
  "Severus",
  "Danaos",
  "Hilarus",
  "Rutuba",
  "Columbus",
  "Triumphus",
];
const PAIRS: [Kind, Kind][] = [
  ["secutor", "retiarius"],
  ["murmillo", "thraex"],
];

export function dice(seed: number) {
  let a = (seed * 0x9e3779b1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let made: { id: number; bout: Bout } | null = null;
export function boutOf(id: number): Bout {
  if (made?.id === id) return made.bout;
  const roll = dice(id + 1);
  const names = [...NAMES];
  const name = () => names.splice(Math.floor(roll() * names.length), 1)[0];
  const pair = PAIRS[Math.floor(roll() * PAIRS.length)];
  const kinds = roll() < 0.5 ? pair : ([pair[1], pair[0]] as [Kind, Kind]);
  const winner = roll() < 0.5 ? 0 : 1;
  const blows: Blow[] = [];
  let at = FIRST_BLOW + roll() * 1.5;
  while (at < LAST_BLOW - 2) {
    const r = roll();
    blows.push({
      at,
      by: roll() < 0.5 ? 0 : 1,
      result: r < 0.5 ? "blocked" : r < 0.8 ? "dodged" : "hit",
    });
    at += 2 + roll() * 1.7;
  }
  const end = LAST_BLOW + roll();
  blows.push({ at: end, by: winner, result: "hit" });
  const bout: Bout = {
    fighters: kinds.map((kind) => ({
      name: name(),
      kind,
      skin: Math.floor(roll() * 5),
    })) as [Fighter, Fighter],
    blows,
    winner,
    end,
    sway: Array.from({ length: 5 }, roll),
  };
  made = { id, bout };
  return bout;
}

/** The bout on now, and how far into it, seconds. There is always one. */
export function nowOn({ day, hour }: WorldTime) {
  const s = day * SECONDS_PER_DAY + (hour - FIRST_HOUR) * SECONDS_PER_HOUR;
  const id = Math.floor(s / BOUT);
  return { bout: boutOf(id), t: s - id * BOUT };
}

/* ------------------------------------------------------ the fight itself */

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};
/** Up and down again over 0..1. */
const bump = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);

/** How long a lunge takes, and when in it the blow lands. */
const LUNGE = 1.1;
const LANDS = 0.45;
/** They stand this far apart, just out of reach. */
const GAP = 2.9;
/** The gates' mouths, on the long axis. */
const GATE_X = 46;

type Spot = { x: number; z: number };

/** Where they fight, and the way from the first fighter to the second. */
function ground(b: Bout, t: number) {
  const s = b.sway;
  const turn = (s[4] < 0.5 ? -1 : 1) * 0.16 * Math.max(0, t - ENTER);
  return {
    x: 6 * Math.sin(t * 0.11 + s[0] * 6),
    z: 3.5 * Math.sin(t * 0.14 + s[1] * 6),
    a: turn + 0.35 * Math.sin(t * 0.5 + s[2] * 6) * ease((t - ENTER) / 3),
  };
}

function fightSpot(b: Bout, side: 0 | 1, at: number): Spot {
  const t = Math.min(at, b.end + DOWN);
  const g = ground(b, t);
  // Along the line between them, outwards positive.
  let out = GAP / 2 + 0.2 * Math.sin(t * 1.7 + b.sway[3] * 6);
  for (const w of b.blows) {
    const u = t - w.at + LANDS;
    if (u < 0) break;
    if (w.by === side) out -= 1.35 * bump(u / LUNGE);
    else if (w.result === "dodged") out += 1.1 * bump((u - 0.15) / 1.3);
    else if (w.result === "hit") out += 0.6 * bump((u - LANDS) / 1.2);
  }
  // Beaten: he falls back a step, and stays there.
  if (side !== b.winner) out += 0.9 * ease((t - b.end) / DOWN);
  const way = side === 0 ? -1 : 1;
  return {
    x: g.x + way * out * Math.cos(g.a),
    z: g.z + way * out * Math.sin(g.a),
  };
}

function spotAt(b: Bout, side: 0 | 1, t: number): Spot {
  const p = fightSpot(b, side, t);
  const away = b.end + AWAY + (side === b.winner ? 0 : 0.8);
  const k = t < ENTER ? 1 - t / ENTER : clamp01((t - away) / (BOUT - away));
  const gate = side === 0 ? -GATE_X : GATE_X;
  return { x: p.x + (gate - p.x) * k, z: p.z * (1 - k) };
}

export type Pose = Spot & {
  yaw: number;
  /** Metres per second along the way he faces: behind him, negative. */
  speed: number;
  /** Seconds since he began a stroke, or null. */
  stroke: number | null;
  /** 0..1 each: shield up, on one knee, arm raised, knocked. */
  guard: number;
  kneel: number;
  raise: number;
  struck: number;
  armed: boolean;
};

export function poseAt(b: Bout, side: 0 | 1, t: number): Pose {
  const p = spotAt(b, side, t);
  const a = spotAt(b, side, t - 0.06);
  const c = spotAt(b, side, t + 0.06);
  const vx = (c.x - a.x) / 0.12;
  const vz = (c.z - a.z) / 0.12;
  const other = spotAt(b, side === 0 ? 1 : 0, t);
  const away = b.end + AWAY + (side === b.winner ? 0 : 0.8);
  // Facing his man; or, going, his gate. Both from where the fight ended, so
  // that he turns one way and keeps to it.
  const going = t > away;
  const from = going ? fightSpot(b, side, t) : p;
  const man = t > b.end + AWAY ? fightSpot(b, side === 0 ? 1 : 0, t) : other;
  const facing = Math.atan2(man.x - from.x, man.z - from.z);
  const gate = side === 0 ? -GATE_X : GATE_X;
  const leaving = Math.atan2(gate - from.x, -from.z);
  const k = ease((t - away) / 0.8);
  const yaw =
    facing +
    Math.atan2(Math.sin(leaving - facing), Math.cos(leaving - facing)) * k;
  let stroke: number | null = null;
  let guard = 0;
  let struck = 0;
  for (const w of b.blows) {
    const u = t - w.at;
    if (u < -0.6) break;
    if (w.by === side) {
      if (u < 0.95) stroke = u + 0.6;
    } else {
      if (w.result === "blocked")
        guard = Math.max(guard, bump((u + 0.5) / 1.2));
      if (w.result === "hit") struck = Math.max(struck, bump((u + 0.05) / 0.9));
    }
  }
  const over = t - b.end;
  const down = ease((over - 0.4) / 0.9) * (1 - ease((over - AWAY + 1) / 1));
  const won = side === b.winner;
  return {
    ...p,
    yaw,
    speed: vx * Math.sin(yaw) + vz * Math.cos(yaw),
    stroke,
    guard,
    struck,
    kneel: won ? 0 : down,
    raise: won
      ? ease((over - VERDICT) / 0.6) * (1 - ease((over - AWAY) / 0.6))
      : ease((over - 1.6) / 0.6) * (1 - ease((over - VERDICT - 0.4) / 0.6)),
    armed: won || over < 0.4,
  };
}

/**
 * What to look at from close by: the first man in as he comes, then the two
 * of them, then the winner on his way out.
 */
export function focusAt(b: Bout, t: number): Spot {
  const p = spotAt(b, 0, t);
  const q = spotAt(b, 1, t);
  const mid = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
  const out = t > b.end;
  const one = out && b.winner === 1 ? q : p;
  const k = out ? ease((t - b.end - AWAY) / 2) : 1 - ease((t - 6) / 6);
  return { x: mid.x + (one.x - mid.x) * k, z: mid.z + (one.z - mid.z) * k };
}

/** The umpire (summa rudis), who keeps to one side and turns with them. */
export function umpireAt(b: Bout, t: number) {
  const spot = (at: number) => {
    const g = ground(b, Math.min(at, b.end + DOWN));
    const x = g.x - 4.6 * Math.sin(g.a);
    const z = g.z + 4.6 * Math.cos(g.a);
    const k = Math.max(1 - at / ENTER, clamp01((at - b.end - AWAY) / 11));
    return { x: x * (1 - k), z: z + (24 - z) * k };
  };
  const p = spot(t);
  const a = spot(t - 0.1);
  const c = spot(t + 0.1);
  const speed = Math.hypot(c.x - a.x, c.z - a.z) / 0.2;
  const g = ground(b, Math.min(t, b.end + DOWN));
  const yaw =
    t > b.end + AWAY
      ? Math.atan2(c.x - a.x, c.z - a.z)
      : Math.atan2(g.x - p.x, g.z - p.z);
  return { ...p, yaw, speed };
}

/** How loud the stands are, 0..1, at `t` seconds into a bout. */
export function roarAt(b: Bout, t: number) {
  let roar = t < 5 ? 0.5 : 0.12;
  for (const w of b.blows) {
    const u = t - w.at;
    if (u < 0) break;
    const top = w === b.blows.at(-1) ? 1 : w.result === "hit" ? 0.75 : 0.3;
    roar = Math.max(roar, top * Math.exp(-u / 2));
  }
  const freed = t - b.end - VERDICT;
  if (freed > 0) roar = Math.max(roar, 0.9 * Math.exp(-freed / 4));
  return roar;
}

const KIND_NAME: Record<Kind, string> = {
  secutor: "secutor",
  retiarius: "retiarius, the net man",
  murmillo: "murmillo",
  thraex: "Thracian",
};

/** What is going on, in words: a heading, and a line under it. */
export function captionAt(b: Bout, t: number): [string, string] {
  const [p, q] = b.fighters;
  const head = `${p.name} v ${q.name}`;
  const won = b.fighters[b.winner];
  const lost = b.fighters[1 - b.winner];
  const over = t - b.end;
  if (over > AWAY + 2) return [head, `${won.name} has won`];
  if (over > VERDICT) return [head, `“Missum!” ${EMPEROR} spares ${lost.name}`];
  if (over > 2.8) return [head, `Spare ${lost.name}? All eyes on ${EMPEROR}`];
  if (over > 1.4) return [head, `${lost.name} raises a finger: mercy?`];
  if (over > 0) return [head, `${lost.name} is down!`];
  if (t < ENTER)
    return [
      head,
      `${p.name}, ${KIND_NAME[p.kind]}, against ${q.name}, ${KIND_NAME[q.kind]}`,
    ];
  const last = b.blows.findLast((w) => t >= w.at && t < w.at + 1.8);
  if (last) {
    const by = b.fighters[last.by].name;
    const on2 = b.fighters[1 - last.by].name;
    if (last.result === "hit") return [head, `“Habet!” ${by} catches ${on2}`];
    if (last.result === "blocked")
      return [
        head,
        `${on2} ${b.fighters[1 - last.by].kind === "retiarius" ? "turns it aside" : "takes it on the shield"}`,
      ];
    return [head, `${on2} springs clear of ${by}`];
  }
  return [head, "They circle, looking for an opening"];
}
