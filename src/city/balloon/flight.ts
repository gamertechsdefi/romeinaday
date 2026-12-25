/**
 * The player's balloon: whether they are in it, where it is, and how it
 * goes: the burner lifts it, the wind they steer by carries it. No three.js.
 */
import { AIR_SPEED } from "./place";

/** The basket's floor, above its underside; and its width. */
export const DECK = 0.14;
export const BASKET = 1.7;
/** The envelope's middle above the basket's underside, and its radius. */
export const BAG = { y: 13, r: 6.4 };
/** As high as it goes: all of Rome lies below. */
export const CEILING = 560;
const UP = 11;
const DOWN = 9;
/** Below this much air it is only skimming the roofs, and slow. */
const LOW = 14;

/** Written by the walker, read by what draws it. */
export const BALLOON = {
  /** They are in it. */
  on: false,
  /** Theirs, left standing somewhere. */
  has: false,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  /** The burner's flame, 0..1. */
  burn: 0,
  /** Metres of air under it. */
  height: 0,
};

/** Balloons out in the city, by whose they are: written by the walker and by
 * what draws the other players, drawn by Balloons.tsx. */
export type Flying = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  burn: number;
};
export const SKY = new Map<string, Flying>();

type Around = {
  /** The top of whatever is under a place, looking down from a height. */
  floor: (x: number, y: number, z: number) => number;
  /** How far it is clear along a level direction, up to `far`. */
  clear: (y: number, dx: number, dz: number, far: number) => number;
};

/** One frame in the air. `lift` is -1 to 1. */
export function fly(
  want: { dx: number; dz: number } | null,
  lift: number,
  around: Around,
  dt: number,
) {
  const b = BALLOON;
  const ground = around.floor(b.x, b.y, b.z);
  const under = Math.max(0, b.y - ground);
  b.height = under;
  b.burn +=
    ((lift > 0 ? 1 : lift < 0 ? 0 : 0.25) - b.burn) * Math.min(1, dt * 6);

  // Softly down over the last few metres.
  const sink = DOWN * Math.min(1, 0.14 + under / 40);
  const vy = lift > 0 ? UP * lift : lift < 0 ? sink * lift : 0;
  b.vy += (vy - b.vy) * (1 - Math.exp(-dt * 1.6));

  // No way on until it is off the ground; the higher, the faster.
  const most =
    under < 0.6
      ? 0
      : 5 + (AIR_SPEED - 7) * Math.min(1, Math.max(0, under - LOW) / 90);
  const tx = want ? want.dx * most : 0;
  const tz = want ? want.dz * most : 0;
  const ease = 1 - Math.exp(-dt * (want ? 0.9 : under < 0.6 ? 5 : 0.6));
  b.vx += (tx - b.vx) * ease;
  b.vz += (tz - b.vz) * ease;

  // A wall or a roof ahead, of the basket or of the bag: stop, and rise.
  const speed = Math.hypot(b.vx, b.vz);
  if (speed > 0.05) {
    const dx = b.vx / speed;
    const dz = b.vz / speed;
    const ahead = 1.4 + speed * 0.5;
    const hit =
      around.clear(b.y + 0.6, dx, dz, ahead) < ahead ||
      around.clear(b.y + BAG.y, dx, dz, ahead + BAG.r) < ahead + BAG.r;
    if (hit) {
      b.vx *= Math.exp(-dt * 9);
      b.vz *= Math.exp(-dt * 9);
      if (want) b.vy = Math.max(b.vy, 3);
    }
  }

  // Not beyond the country round the city.
  const nx = b.x + b.vx * dt;
  const nz = b.z + b.vz * dt;
  if (Math.hypot(nx, nz) < 3700) {
    b.x = nx;
    b.z = nz;
  } else {
    b.vx = 0;
    b.vz = 0;
  }
  b.y = Math.min(CEILING, b.y + b.vy * dt);
  const now = around.floor(b.x, b.y, b.z);
  if (b.y <= now) {
    b.y = now;
    b.vy = Math.max(0, b.vy);
  }
  if (speed > 1 && want) {
    const to = Math.atan2(b.vx, b.vz);
    const off = Math.atan2(Math.sin(to - b.yaw), Math.cos(to - b.yaw));
    b.yaw += off * (1 - Math.exp(-dt * 0.8));
  }
}
