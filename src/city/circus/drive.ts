/**
 * A player's own chariot, as numbers: how far round it is, how far out from
 * the barrier, and how it goes. The horses follow the track of themselves;
 * the driver moves them in or out, whips them on and holds them back. The
 * inside is the shorter way round a bend, but it can't be taken at full
 * gallop. Pure functions: the browser drives with them, and the game server
 * checks the drive from where it sees the player.
 */
import {
  BEND,
  EAST,
  FINISH,
  LAP,
  MID,
  OFF,
  onTrack,
  type Race,
  runAt,
  START,
  STRAIGHT,
  teamAt,
  WEST,
} from "./race";

/** Seconds at the gates before they open. */
export const WAIT_S = 6;
/** What the first, second and third are given, denarii. */
export const PALMS = [20, 10, 5] as const;
/** Nobody is still driving after this long, seconds. */
const GIVEN_UP_S = 400;
/** Nobody gets round sooner. */
const LEAST_S = 165;

/** The barrier and the outer wall, as near as a car can go. */
const IN = 8.6;
const OUT = 35.4;
/** Metres per second: the gallop, whipped on, and held in. */
const GALLOP = 14;
const WHIPPED = 17.2;
const HELD = 9;
/** How fast a team moves across the track. */
const ACROSS = 5.5;
/** Seconds the horses can be whipped for, and to get their wind back. */
const WIND_S = 7;
const REST_S = 17;

export type Drive = {
  /** Metres from the first turning post, as the race counts them. */
  s: number;
  /** Metres out from the line of the barrier. */
  r: number;
  v: number;
  /** Across the track, metres per second, outwards. */
  across: number;
  /** The horses' wind, 0..1; and whether it ran out. */
  wind: number;
  spent: boolean;
  /** Just touched something, or sliding wide: 0..1, dying away. */
  knock: number;
  slide: number;
};

export const atGates = (): Drive => ({
  s: START,
  r: 9 + 3 * 7.5,
  v: 0,
  across: 0,
  wind: 1,
  spent: false,
  knock: 0,
  slide: 0,
});

/** In a bend, by the metres run. */
export function inBend(s: number) {
  if (s < 0) return false;
  const u = s % LAP;
  return (u > STRAIGHT && u < STRAIGHT + BEND) || u > 2 * STRAIGHT + BEND;
}
/** As fast as a bend can be taken this far out. */
export const bendPace = (r: number) => 3.5 * Math.sqrt(r);

export type Hands = {
  /** Outwards (to the right) above 0, in towards the barrier below. */
  steer: number;
  whip: boolean;
  hold: boolean;
};

/** One frame of the drive, `t` seconds into the race. */
export function drive(
  d: Drive,
  hands: Hands,
  race: Race,
  mine: number,
  t: number,
  dt: number,
) {
  const near = (x: number, to: number, by: number) =>
    x + Math.max(-by * dt, Math.min(by * dt, to - x));
  d.knock = Math.max(0, d.knock - dt * 1.6);
  d.slide = Math.max(0, d.slide - dt * 2.5);
  if (t < OFF) return;
  const home = d.s >= FINISH;
  const whip = hands.whip && !d.spent && !home;
  d.wind = Math.min(
    1,
    Math.max(0, d.wind + dt * (whip ? -1 / WIND_S : 1 / REST_S)),
  );
  if (d.wind === 0) d.spent = true;
  else if (d.wind > 0.3) d.spent = false;
  const want = home || hands.hold ? HELD : whip ? WHIPPED : GALLOP;
  d.v = near(d.v, want, want > d.v ? 4.2 : 7);
  d.across +=
    (hands.steer * ACROSS * Math.min(1, d.v / 8) - d.across) *
    (1 - Math.exp(-dt * 5));

  const bend = inBend(d.s);
  const over = bend ? d.v - bendPace(d.r) : 0;
  let r = d.r + d.across * dt;
  if (over > 0) {
    // Too fast for it: out they swing, and lose their stride.
    r += over * 1.5 * dt;
    d.v -= over * 1.1 * dt;
    d.slide = Math.min(1, Math.max(d.slide, over / 3));
  }
  if (r < IN || r > OUT) {
    r = Math.min(OUT, Math.max(IN, r));
    // Along the stones.
    if (Math.abs(d.across) > 0.8) {
      d.v -= d.v * 0.3 * dt;
      d.knock = 1;
    }
    d.across = 0;
  }
  d.r = r;
  for (let i = 0; i < 4; i++) {
    if (i === mine) continue;
    const other = runAt(race, i, t);
    const ahead = other - d.s;
    if (Math.abs(ahead) > 7.5) continue;
    const p = teamAt(race, i, t);
    const off = d.r - toTrack(p.x, p.z).r;
    if (Math.abs(off) > 3.7) continue;
    // Wheel to wheel they shoulder apart; behind, there is no way through.
    d.r = Math.min(OUT, Math.max(IN, d.r + Math.sign(off || 1) * 3.2 * dt));
    if (ahead > 2.5) d.v = Math.min(d.v, Math.max(8, p.speed - 0.6));
    else d.v -= d.v * 0.06 * dt;
    d.knock = Math.max(d.knock, 0.6);
  }
  d.s += d.v * dt * (inBend(d.s) ? MID / d.r : 1);
}

/** Where a drive is, in the circus's own frame. */
export function driveAt(d: Drive) {
  const [x, z] = onTrack(d.s, d.r);
  const [ax, az] = onTrack(d.s - 0.4, d.r);
  const [bx, bz] = onTrack(d.s + 0.4, d.r);
  const along = Math.atan2(bx - ax, bz - az);
  // Pointing a little the way they cross.
  return { x, z, yaw: along - Math.atan2(d.across, Math.max(5, d.v)) };
}

/** The nearest point of the track to a place in it: metres past the first
 * turning post (within a lap), and metres out. */
export function toTrack(x: number, z: number) {
  if (x > EAST) {
    const a = Math.atan2(x - EAST, z);
    return { u: STRAIGHT + a * MID, r: Math.hypot(x - EAST, z) };
  }
  if (x < WEST) {
    const a = Math.atan2(WEST - x, -z);
    return {
      u: 2 * STRAIGHT + BEND + a * MID,
      r: Math.hypot(x - WEST, z),
    };
  }
  return z > 0
    ? { u: x - WEST, r: z }
    : { u: STRAIGHT + BEND + EAST - x, r: -z };
}

/** The place, from 1, of a player home after `seconds` on the race's watch. */
export const palmFor = (race: Race, seconds: number) =>
  1 + race.order.filter((i) => race.home[i] < seconds).length;

/** One player's race, as the server follows it. */
export type Entry = {
  id: number;
  mine: number;
  /** When the race's own watch read 0, ms. */
  start: number;
  /** Metres run, and where they were last seen. */
  run: number;
  u: number | null;
  at: number;
};

/** Into a race of their own, to start in a moment. */
export function enterRace(now: number): Entry {
  const id = Math.floor(now / 1000);
  return {
    id,
    mine: id % 4,
    start: now - (OFF - WAIT_S) * 1000,
    run: 0,
    u: null,
    at: now,
  };
}

/**
 * They are at (x, z), in the circus's frame, at `now`: returns the watch's
 * reading if they have just crossed the line, "out" if this is no race any
 * more, else null.
 */
export function followDrive(
  e: Entry,
  x: number,
  z: number,
  now: number,
): number | "out" | null {
  const t = (now - e.start) / 1000;
  if (t > GIVEN_UP_S) return "out";
  const { u, r } = toTrack(x, z);
  if (r < IN - 2 || r > OUT + 3) return e.u === null ? null : "out";
  if (e.u === null) {
    // At the gates: short of the first turning post.
    if (x > WEST + 5 || z < 0) return null;
    e.run = u - LAP;
  } else {
    let by = u - e.u;
    if (by < -LAP / 2) by += LAP;
    if (by > LAP / 2) by -= LAP;
    if (Math.abs(by) > ((now - e.at) / 1000) * 31 + 9) return "out";
    const before = e.run;
    e.run += by;
    if (e.run >= FINISH) {
      const k = (FINISH - before) / Math.max(0.01, by);
      const when = (e.at + (now - e.at) * k - e.start) / 1000;
      return when < LEAST_S ? "out" : when;
    }
  }
  e.u = u;
  e.at = now;
  return null;
}
