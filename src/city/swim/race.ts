/**
 * The race over and back, as numbers: a new heat may start every HEAT_S
 * seconds by the world's clock, so players who join in the same moment swim
 * the same heat against the same five, with nothing more to send. Pure
 * functions, shared with the server, which times a life's race itself.
 */
import { HALF, LENGTH, toCourse } from "./place";

/** Heats start on these seconds; nobody is rushed into one nearer than SOON. */
const HEAT_S = 15;
const SOON_S = 6;
/** A swimmer still out after this long is not coming, seconds. */
export const GIVEN_UP_S = 210;
/** Nobody swims a length faster than this, metres per second. */
const FASTEST = 2.45;

/** What the first, second and third are given, denarii. */
export const PRIZES = [12, 6, 3] as const;

/** Lanes, metres along the rope: the five, and players as they come. */
const LANES = [-7.5, -4.5, -1.5, 4.5, 7.5];
const PLAYERS = [1.5, 10.5, -10.5, 3, -3, 6, -6, 9, -9];
export const laneOf = (n: number) => PLAYERS[n % PLAYERS.length];

/** Three men and two women, in the order of the lanes. */
export const SEXES = ["male", "female", "male", "male", "female"] as const;
const NAMES = {
  male: [
    "Rufus",
    "Hermes",
    "Felix",
    "Vitalis",
    "Eros",
    "Hilarus",
    "Primus",
    "Nereus",
    "Tiberinus",
  ],
  female: ["Marcia", "Cloelia", "Successa", "Nymphe", "Aurelia"],
};

export type Swimmer = {
  name: string;
  lane: number;
  /** Seconds from the start to touching home. */
  time: number;
  /** How much they surge and flag, and when. */
  ebb: number;
  wave: number;
};

/** The heat a swimmer putting their name down now goes into: its number, and
 * when it starts, ms. */
export function nextHeat(now: number) {
  const heat = Math.ceil((now / 1000 + SOON_S) / HEAT_S);
  return { heat, start: heat * HEAT_S * 1000 };
}

function dice(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Who the five are, and how they will do. */
export function fieldOf(heat: number): Swimmer[] {
  const roll = dice(heat);
  const names = { male: [...NAMES.male], female: [...NAMES.female] };
  // The best of the day is hard to beat, the rest less so.
  let time = 84 + roll() * 6;
  const times = LANES.map((_, i) => {
    if (i > 0) time += 1.5 + roll() * 4.5;
    return time;
  });
  return LANES.map((lane, i) => {
    const pool = names[SEXES[i]];
    const [name] = pool.splice(Math.floor(roll() * pool.length), 1);
    const [mine] = times.splice(Math.floor(roll() * times.length), 1);
    return {
      name,
      lane,
      time: mine,
      ebb: 0.1 + roll() * 0.12,
      wave: 2 + Math.floor(roll() * 3),
    };
  });
}

/** How far one of the five has swum, `t` seconds into the race. */
export function swum(s: Swimmer, t: number) {
  const k = Math.min(1, Math.max(0, t / s.time));
  const w = Math.PI * 2 * s.wave;
  // Slower off the rope than in full swing.
  const surge = (s.ebb * Math.sin(w * k)) / w;
  return LENGTH * 2 * Math.min(1, Math.max(0, k - surge));
}

/** The place, from 1, of someone home after `seconds`. */
export const placeAfter = (heat: number, seconds: number) =>
  1 + fieldOf(heat).filter((s) => s.time < seconds).length;

export const ORDINAL = ["1st", "2nd", "3rd", "4th", "5th", "6th"];

/** One player's race: the same marks to pass in the browser and the server. */
export type Entry = {
  heat: number;
  start: number;
  lane: number;
  /** Seen at the rope, once taken there. */
  ready: boolean;
  /** Touched the far rope: when, ms. */
  turned: number;
  /** How far across they were last seen, and when. */
  u: number;
  at: number;
};

export const enterHeat = (
  heat: number,
  start: number,
  lane: number,
): Entry => ({ heat, start, lane, ready: false, turned: 0, u: 0, at: start });

/** Arm's reach: a hand on the rope is enough. */
const TOUCH = 0.7;

/**
 * They are at (x, z) at `now`. Returns the seconds they took if they have
 * just come home, "out" if they have left the race, else null.
 */
export function follow(
  e: Entry,
  x: number,
  z: number,
  now: number,
): number | "out" | null {
  const { u, v } = toCourse(x, z);
  const from = { u: e.u, at: e.at };
  e.u = u;
  e.at = now;
  // Off before the word is given.
  if (now < e.start) {
    const there = u < 4 && u > -6;
    if (there) e.ready = true;
    return e.ready && !there ? "out" : null;
  }
  if (now - e.start > GIVEN_UP_S * 1000) return "out";
  if (u < -7 || u > LENGTH + 25 || Math.abs(v) > 45) return "out";
  if (Math.abs(v) > HALF) return null;
  /** The moment they crossed `line`, between the last two places seen. */
  const crossed = (line: number) => {
    const k = u === from.u ? 1 : (line - from.u) / (u - from.u);
    const since = Math.max(e.start, from.at);
    return since + Math.min(1, Math.max(0, k)) * (now - since);
  };
  const length = (LENGTH / FASTEST) * 1000;
  if (!e.turned) {
    if (u < LENGTH - TOUCH) return null;
    const when = crossed(LENGTH - TOUCH);
    if (when - e.start < length) return "out";
    e.turned = when;
    return null;
  }
  if (u > TOUCH) return null;
  const when = crossed(TOUCH);
  return when - e.turned < length ? "out" : (when - e.start) / 1000;
}
