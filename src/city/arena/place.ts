/**
 * Where the Colosseum is, in the world: turning the plan's local positions
 * into the city's and back, and who is inside. No three.js: the game server
 * counts the spectators with it.
 */
import { FOOTPRINTS, type Footprint } from "../data/footprints";
import {
  ellipseNormal,
  ellipsePoint,
  FACADE,
  locate,
  TIERS,
} from "../landmarks/colosseumPlan";
import { SPAWN } from "../walk/player";
import type { Seat } from "../walk/seats";
import { groundAt } from "../world/heightfield";

const HERE = FOOTPRINTS.find((f) => f.id === "colosseum") as Footprint;
export const ARENA_AT = {
  x: HERE.x,
  z: HERE.z,
  rot: HERE.rot,
  /** The levelled terrace the building stands on. */
  y: groundAt(HERE.x, HERE.z),
};
const cos = Math.cos(HERE.rot);
const sin = Math.sin(HERE.rot);

export function toWorld(x: number, z: number): [number, number] {
  return [HERE.x + x * cos - z * sin, HERE.z + x * sin + z * cos];
}

export function toLocal(x: number, z: number): [number, number] {
  const dx = x - HERE.x;
  const dz = z - HERE.z;
  return [dx * cos + dz * sin, -dx * sin + dz * cos];
}

/** How far it is from the middle of the arena. */
export function fromArena(x: number, z: number) {
  return Math.hypot(x - HERE.x, z - HERE.z);
}

function within(x: number, z: number, out: number) {
  const dx = x - HERE.x;
  const dz = z - HERE.z;
  if (Math.hypot(dx, dz) > 98 + out) return false;
  return locate(dx * cos + dz * sin, -dx * sin + dz * cos).o < FACADE + out;
}
/** Inside the Colosseum: anywhere within its outer arcade, on any floor. */
export const inArena = (x: number, z: number) => within(x, z, 2);
/** Outside again: on the square before it, where a walk begins. */
export const outsideArena = () => ({
  x: SPAWN.x,
  z: SPAWN.z,
  yaw: Math.atan2(HERE.x - SPAWN.x, HERE.z - SPAWN.z),
});
/** In it, or in the street round it. */
export function byArena(x: number, z: number) {
  return within(x, z, 14);
}

/**
 * A good free seat: low in the first rank, by the middle of the south side,
 * between the gate there and the stairs, so that the emperor's box is right
 * across, over the fighters' heads. `pick` is 0..1.
 */
export function goodSeat(pick: number): {
  seat: Seat;
  stand: [number, number, number];
} {
  const tier = TIERS[0];
  const u = pick % 1;
  const along = (u < 0.5 ? -1 : 1) * (0.1 + 0.14 * ((u * 2) % 1));
  const t = Math.PI / 2 + along;
  const depth = (tier.o1 - tier.o0) / tier.steps;
  const rise = (tier.y1 - tier.y0) / tier.steps;
  const row = 5 + Math.floor(((u * 8) % 1) * 5);
  const front = tier.o0 + row * depth;
  const y = tier.y0 + row * rise;
  const [nx, nz] = ellipseNormal(t);
  const at = (o: number) => {
    const [x, z] = ellipsePoint(t, o);
    return toWorld(x, z);
  };
  const [sx, sz] = at(front - 0.18);
  const [x, z] = at(front + depth / 2);
  return {
    seat: {
      x: sx,
      y: ARENA_AT.y + y - rise,
      z: sz,
      yaw: Math.atan2(-nx * cos + nz * sin, -nx * sin - nz * cos),
      tier: tier.name,
    },
    stand: [x, ARENA_AT.y + y, z],
  };
}
