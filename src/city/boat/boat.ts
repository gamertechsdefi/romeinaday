/**
 * The player's skiff: whether they are in it, where it is, and how it goes:
 * sculled from the stern with one long oar, as boatmen still do. No three.js.
 */
import { floats } from "./place";

/** Metres per second: an easy stroke, and a hard one; the river's own. */
const EASY = 3;
const HARD = 5;
/** From its middle to its bow, and half as wide. */
export const BOW = 2.6;
/** The deck the sculler stands on, above the water. */
export const STANDS = 0.24;
/** And so far behind the skiff's middle. */
export const AFT = 1.55;
/** The hire of one, for the day. */
export const BOAT_HIRE = 2;

/** Written by the walker, read by what draws it. */
export const BOAT = {
  /** Theirs, somewhere on the river. */
  has: false,
  /** They are in it. */
  on: false,
  x: 0,
  z: 0,
  yaw: 0,
  speed: 0,
  /** The oar's round, radians. */
  oar: 0,
};

const turn = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** One frame at the oar. `clear` says whether a hull may lie at a place. */
export function scull(
  want: { yaw: number; hard: boolean } | null,
  clear: (x: number, z: number) => boolean,
  dt: number,
) {
  let target = 0;
  if (want) {
    const off = turn(BOAT.yaw, want.yaw);
    const most = (0.55 + 0.5 * Math.min(1, BOAT.speed / EASY)) * dt;
    BOAT.yaw += Math.max(-most, Math.min(most, off));
    target = (want.hard ? HARD : EASY) * Math.max(0.15, Math.cos(off));
    BOAT.oar += dt * (want.hard ? 5.2 : 3.4);
  }
  BOAT.speed +=
    (target - BOAT.speed) * (1 - Math.exp(-dt * (want ? 0.9 : 0.5)));
  const nx = BOAT.x + Math.sin(BOAT.yaw) * BOAT.speed * dt;
  const nz = BOAT.z + Math.cos(BOAT.yaw) * BOAT.speed * dt;
  /** How much of it would be aground, or in something. */
  const stuck = (x: number, z: number) =>
    [0, BOW, -BOW * 0.8].filter((d) => {
      const px = x + Math.sin(BOAT.yaw) * d;
      const pz = z + Math.cos(BOAT.yaw) * d;
      return !(floats(px, pz) && clear(px, pz));
    }).length;
  // Its stern may lie in the shallows at a landing: it can come off them, but
  // no further on.
  const there = stuck(nx, nz);
  if (there === 0 || (there < 3 && there <= stuck(BOAT.x, BOAT.z))) {
    BOAT.x = nx;
    BOAT.z = nz;
  } else BOAT.speed = Math.min(BOAT.speed, 0.3) * 0.5;
}
