/**
 * Somewhere to sit: the stepped seats of the Colosseum, the Circus and
 * the Ludus Magnus. Given where the player stands, find the row underfoot and the place
 * to sit on it, facing the arena.
 */
import { circusSeat } from "../circus/place";
import { FOOTPRINTS, type Footprint } from "../data/footprints";
import {
  ellipseNormal,
  ellipsePoint,
  locate,
  treadAt,
} from "../landmarks/colosseumPlan";
import * as ludus from "../landmarks/ludusPlan";
import { groundAt } from "../world/heightfield";

const COLOSSEUM = FOOTPRINTS.find((f) => f.id === "colosseum") as Footprint;
const cos = Math.cos(COLOSSEUM.rot);
const sin = Math.sin(COLOSSEUM.rot);
/** The terrace the building stands on (see Landmarks). */
const BASE = groundAt(COLOSSEUM.x, COLOSSEUM.z);

/** Feet a little in front of the riser, on the row below the seat. */
const FEET_FORWARD = 0.18;

export type Seat = {
  x: number;
  y: number;
  z: number;
  /** Facing the arena. */
  yaw: number;
  /** Which rank of seats, in Latin. */
  tier: string;
};

/** The seat for someone standing at (x, y, z), if they stand on a row. */
export function seatAt(x: number, y: number, z: number): Seat | null {
  return colosseumSeat(x, y, z) ?? circusSeat(x, y, z) ?? ludusSeat(x, y, z);
}

function colosseumSeat(x: number, y: number, z: number): Seat | null {
  const dx = x - COLOSSEUM.x;
  const dz = z - COLOSSEUM.z;
  // World to the building's frame (Landmarks turns it by -rot).
  const lx = dx * cos + dz * sin;
  const lz = -dx * sin + dz * cos;
  const { t, o } = locate(lx, lz);
  // The capsule's rounded foot may rest on the row behind or in front of
  // its centre: take the row at the height of the feet.
  let tread: ReturnType<typeof treadAt> = null;
  for (const d of [0, 0.32, -0.32]) {
    const r = treadAt(o + d);
    if (!r) continue;
    const off = Math.abs(y - (BASE + r.y));
    if (off < 0.25 && (!tread || off < Math.abs(y - (BASE + tread.y))))
      tread = r;
  }
  if (!tread) return null;
  // A seat needs a row below it for the feet.
  if (tread.front <= tread.tier.o0 + 1e-6) return null;

  const so = tread.front - FEET_FORWARD;
  const [sx, sz] = ellipsePoint(t, so);
  const [nx, nz] = ellipseNormal(t);
  // Back to the world, facing inwards: towards the arena.
  const wx = COLOSSEUM.x + sx * cos - sz * sin;
  const wz = COLOSSEUM.z + sx * sin + sz * cos;
  const fx = -nx * cos + nz * sin;
  const fz = -nx * sin - nz * cos;
  return {
    x: wx,
    y: BASE + tread.y - tread.rise,
    z: wz,
    yaw: Math.atan2(fx, fz),
    tier: tread.tier.name,
  };
}

const LUDUS = FOOTPRINTS.find((f) => f.id === "ludus") as Footprint;
const lcos = Math.cos(LUDUS.rot);
const lsin = Math.sin(LUDUS.rot);
const LUDUS_BASE = groundAt(LUDUS.x, LUDUS.z);

function ludusSeat(x: number, y: number, z: number): Seat | null {
  const dx = x - LUDUS.x;
  const dz = z - LUDUS.z;
  if (Math.hypot(dx, dz) > 60) return null;
  const lx = dx * lcos + dz * lsin;
  const lz = -dx * lsin + dz * lcos;
  const { t, o } = ludus.locate(lx, lz);
  let row: ReturnType<typeof ludus.rowAt> = null;
  for (const d of [0, 0.32, -0.32]) {
    const r = ludus.rowAt(o + d);
    if (!r) continue;
    const off = Math.abs(y - (LUDUS_BASE + r.y));
    if (off < 0.25 && (!row || off < Math.abs(y - (LUDUS_BASE + row.y))))
      row = r;
  }
  // The first row is the arena wall's top: no row below it for the feet.
  if (!row || row.i === 0) return null;
  const [sx, sz] = ludus.ellipsePoint(t, row.front - FEET_FORWARD);
  const [nx, nz] = ludus.ellipseNormal(t);
  const fx = -nx * lcos + nz * lsin;
  const fz = -nx * lsin - nz * lcos;
  return {
    x: LUDUS.x + sx * lcos - sz * lsin,
    y: LUDUS_BASE + row.y - row.rise,
    z: LUDUS.z + sx * lsin + sz * lcos,
    yaw: Math.atan2(fx, fz),
    tier: "cavea",
  };
}
