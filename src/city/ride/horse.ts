/**
 * The player's own horse: whether they have one, where it is, and how it
 * goes under them. No three.js or React but for the small store at the end,
 * which the horse button reads.
 */
import { useSyncExternalStore } from "react";

/** Metres per second: a walk, a trot, and the fastest a horse can go. */
const WALK = 1.8;
const TROT = 4.4;
export const GALLOP = 13.5;
/** Given its head it is soon in a canter, and from there gathers speed the
 * longer it runs: some twelve seconds until it can go no faster. */
const CANTER = 7;
const GATHERS = { quick: 4.5, slow: 0.95, last: 0.35 };
/** How hard it can pull up, metres per second, each second. */
const PULLS = 10;
/** From its middle to its nose. */
const NOSE = 1.55;
/** How near one must be to get on. */
const REACH = 3;
/** The rider sits this much higher than they stand. */
export const SADDLE = 0.56;

/** What can be done with it now, for the button and the H key. */
export type HorseState =
  | "none"
  /** In the saddle. */
  | "riding"
  /** Near enough to get on. */
  | "near"
  /** Left somewhere: it can be called. */
  | "away"
  /** Under a roof or in the stands, where no horse may come. */
  | "indoors";

/** Written by the walker, read by what draws it and the maps. */
export const HORSE = {
  has: false,
  /** Lent to a visitor, not hired in a life. */
  lent: false,
  riding: false,
  /** Under them is an ox cart, not a horse (cart.ts). */
  cart: false,
  /** Its colour. */
  coat: 0,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  speed: 0,
};

const turn = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * One frame of riding: the horse turns towards where the rider points, wider
 * the faster it goes, and gathers or loses speed. `room` is how far ahead of
 * its middle the way is clear.
 */
export function rein(
  want: { yaw: number; push: number; run: boolean } | null,
  room: number,
  dt: number,
) {
  let target = 0;
  if (want) {
    const off = turn(HORSE.yaw, want.yaw);
    const most = (3.4 - 1.6 * Math.min(1, HORSE.speed / GALLOP)) * dt;
    HORSE.yaw += Math.max(-most, Math.min(most, off));
    const pace = want.run ? GALLOP : want.push < 0.6 ? WALK : TROT;
    // Slow for a sharp turn, almost on the spot to go back.
    target = pace * Math.max(0.12, Math.cos(off));
  }
  // No faster than it can still stop, short of what is in the way.
  const clear = Math.max(0, room - NOSE);
  target = Math.min(target, clear * 3, Math.sqrt(2 * PULLS * 0.85 * clear));
  const { quick, slow, last } = GATHERS;
  const share = Math.max(0, (HORSE.speed - CANTER) / (GALLOP - CANTER));
  const gathers = HORSE.speed < CANTER ? quick : slow + (last - slow) * share;
  const by = (target > HORSE.speed ? gathers : PULLS) * dt;
  HORSE.speed += Math.max(-by, Math.min(by, target - HORSE.speed));
}

/** How far ahead to look, from its middle, for something in the way. */
export const lookAhead = () =>
  NOSE + 0.6 + HORSE.speed * 0.3 + HORSE.speed ** 2 / (2 * PULLS * 0.85);

export const withinReach = (x: number, z: number) =>
  Math.hypot(HORSE.x - x, HORSE.z - z) < REACH;

let state: HorseState = "none";
const listeners = new Set<() => void>();
export function setHorseState(s: HorseState) {
  if (s === state) return;
  state = s;
  for (const l of listeners) l();
}
export function useHorse() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => "none" as HorseState,
  );
}
