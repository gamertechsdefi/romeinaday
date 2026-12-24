/**
 * Where the Circus Maximus is, in the world, and the seats in it. No
 * three.js: the game server counts the spectators with it.
 */
import { FOOTPRINTS, type Footprint } from "../data/footprints";
import {
  CAVEA,
  circusRow,
  GATES_X,
  outFrom,
  ROWS,
  TRACK,
} from "../landmarks/circusPlan";
import type { Seat } from "../walk/seats";
import { groundAt } from "../world/heightfield";

const HERE = FOOTPRINTS.find((f) => f.id === "circus") as Footprint;
export const CIRCUS_AT = {
  x: HERE.x,
  z: HERE.z,
  rot: HERE.rot,
  y: groundAt(HERE.x, HERE.z),
};
const cos = Math.cos(HERE.rot);
const sin = Math.sin(HERE.rot);

/** Where the finish line crosses the track, on the +z side. */
export const FINISH_X = 40;
/** The arcade stands this far out; and where its doorkeepers call from. */
const WALL = CAVEA + 3;
const DOOR = WALL + 11;

export function circusToWorld(x: number, z: number): [number, number] {
  return [HERE.x + x * cos - z * sin, HERE.z + x * sin + z * cos];
}
function toLocal(x: number, z: number): [number, number] {
  const dx = x - HERE.x;
  const dz = z - HERE.z;
  return [dx * cos + dz * sin, -dx * sin + dz * cos];
}

export const circusToLocal = toLocal;

/** How far outside its walls, roughly; 0 or less within. */
export function fromCircus(x: number, z: number) {
  const [lx, lz] = toLocal(x, z);
  return Math.max(outFrom(lx, lz).o - WALL, GATES_X - 8 - lx);
}

export const inCircus = (x: number, z: number) => fromCircus(x, z) < 0;
/** Inside, or close enough to its wall to be let in. */
export const byCircus = (x: number, z: number) =>
  fromCircus(x, z) < DOOR - WALL;

function seatOn(lx: number, lz: number, row: (typeof ROWS)[number]): Seat {
  const { o, nx, nz } = outFrom(lx, lz);
  const back = row.front - 0.18 - o;
  const [x, z] = circusToWorld(lx + nx * back, lz + nz * back);
  return {
    x,
    y: CIRCUS_AT.y + row.y - row.rise,
    z,
    yaw: Math.atan2(-nx * cos + nz * sin, -nx * sin - nz * cos),
    tier: "cavea",
  };
}

/** The seat for someone standing at (x, y, z), if they stand on a row. */
export function circusSeat(x: number, y: number, z: number): Seat | null {
  const [lx, lz] = toLocal(x, z);
  if (lx < GATES_X) return null;
  const { o } = outFrom(lx, lz);
  if (o < 0 || o > CAVEA) return null;
  let best: { row: (typeof ROWS)[number]; off: number } | null = null;
  for (const d of [0, 0.32, -0.32]) {
    const row = circusRow(o + d);
    if (!row || row.first) continue;
    const off = Math.abs(y - (CIRCUS_AT.y + row.y));
    if (off < 0.25 && (!best || off < best.off)) best = { row, off };
  }
  return best && seatOn(lx, lz, best.row);
}

/** A good free seat, near the finish and the emperor beside it. `pick` is 0..1. */
export function goodCircusSeat(pick: number) {
  const along = FINISH_X - 17 - ((pick * 7) % 1) * 14;
  const row = ROWS[5 + Math.floor(pick * 6)];
  const lz = TRACK.width / 2 + row.front + row.depth / 2;
  const [x, z] = circusToWorld(along, lz);
  return {
    seat: seatOn(along, lz, row),
    stand: [x, CIRCUS_AT.y + row.y, z] as [number, number, number],
  };
}

/** Outside again, by the arcade: where journeys to the Circus end. */
export function outsideCircus() {
  const [x, z] = circusToWorld(18.5, TRACK.width / 2 + WALL + 9);
  return { x, z, yaw: Math.atan2(HERE.x - x, HERE.z - z) };
}
