/**
 * Blood, asked for by whatever has just been hurt: drops that fly and fall,
 * the marks they leave, and what gathers under the dead. Plain lists of
 * fixed length, the oldest giving way; Bleeding.tsx draws them. No three.js.
 */
const G = 9.81;

export type Drop = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  /** The ground under it, if known already. */
  floor: number | null;
  /** Seconds in the air; -1 when it is down. */
  t: number;
};
export type Stain = {
  x: number;
  y: number;
  z: number;
  /** Which way the ground slopes: its rise along x and z. */
  sx: number;
  sz: number;
  turn: number;
  /** How wide it gets, how quickly (seconds), and its age. */
  size: number;
  grows: number;
  t: number;
};
export const DROPS: Drop[] = Array.from({ length: 160 }, () => ({
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  size: 0,
  floor: null,
  t: -1,
}));
/** Seconds before a stain has dried away. */
export const DRIES = 60;
export const STAINS: Stain[] = Array.from({ length: 110 }, () => ({
  x: 0,
  y: 0,
  z: 0,
  sx: 0,
  sz: 0,
  turn: 0,
  size: 0,
  grows: 0.1,
  t: DRIES,
}));
let drop = 0;
let stain = 0;

type Floor = (x: number, y: number, z: number) => number | null;

/** A wound at (x, y, z), struck along (nx, nz): `much` is 0..1 and over. */
export function bleed(
  x: number,
  y: number,
  z: number,
  nx: number,
  nz: number,
  much: number,
  floor: number | null = null,
) {
  const n = Math.min(26, Math.round(4 + 14 * much));
  for (let i = 0; i < n; i++) {
    const out = (0.5 + Math.random() * 1.9) * (0.6 + 0.5 * much);
    Object.assign(DROPS[drop], {
      x: x + (Math.random() - 0.5) * 0.12,
      y: y + (Math.random() - 0.5) * 0.16,
      z: z + (Math.random() - 0.5) * 0.12,
      vx: nx * out + (Math.random() - 0.5) * 1.5,
      vy: 0.3 + Math.random() * 1.9,
      vz: nz * out + (Math.random() - 0.5) * 1.5,
      size: 0.011 + Math.random() ** 2 * 0.021,
      floor,
      t: 0,
    });
    drop = (drop + 1) % DROPS.length;
  }
}

/** A mark on the ground, or a pool that spreads. */
export function mark(
  x: number,
  y: number,
  z: number,
  size: number,
  grows = 0.12,
  floor?: Floor,
) {
  const e = 0.25;
  const rise = (ax: number, az: number) => {
    if (!floor || size < 0.12) return 0;
    const a = floor(x + ax, y, z + az);
    const b = floor(x - ax, y, z - az);
    const s = a === null || b === null ? 0 : (a - b) / (2 * e);
    // A step or a kerb is not a slope.
    return Math.abs(s) > 0.5 ? 0 : s;
  };
  Object.assign(STAINS[stain], {
    x,
    y,
    z,
    sx: rise(e, 0),
    sz: rise(0, e),
    turn: Math.random() * Math.PI * 2,
    size,
    grows,
    t: 0,
  });
  stain = (stain + 1) % STAINS.length;
}

/** One frame: drops fall, and mark whatever they fall on. */
export function flow(dt: number, floor: Floor) {
  for (const d of DROPS) {
    if (d.t < 0) continue;
    d.t += dt;
    d.vy -= G * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
    if (d.vy > 0) continue;
    // Looked up once, on the way down.
    d.floor ??= floor(d.x, d.y, d.z) ?? Number.NEGATIVE_INFINITY;
    if (d.y > d.floor && d.t < 2.5) continue;
    d.t = -1;
    // Most are too small to leave anything.
    if (d.size > 0.016 && Number.isFinite(d.floor))
      mark(d.x, d.floor, d.z, d.size * (2.6 + Math.random() * 3), 0.1);
  }
  for (const s of STAINS) if (s.t < DRIES) s.t += dt;
}

export function dryUp() {
  for (const d of DROPS) d.t = -1;
  for (const s of STAINS) s.t = DRIES;
}

// For tests in development, like `__walk`: how many drops are in the air.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined")
  Object.assign(window, {
    __blood: () => DROPS.filter((d) => d.t >= 0).length,
  });
