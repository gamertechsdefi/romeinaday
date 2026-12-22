import { CatmullRomCurve3, Vector3 } from "three";
import { FOOTPRINTS, footprintDistance } from "../data/footprints";
import {
  HILLS,
  type Hill,
  TIBER_POINTS,
  TIBER_WIDTH,
  WORLD_SIZE,
} from "../data/layout";

/** Smooth curve through the Tiber's points, at y = 0. */
export const tiberCurve = new CatmullRomCurve3(
  TIBER_POINTS.map(([x, z]) => new Vector3(x, 0, z)),
  false,
  "centripetal",
);

// About one sample every 35 m: fine enough for distance tests.
const RIVER = tiberCurve.getSpacedPoints(240);

export function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Shortest distance from (x, z) to the river's centre line. */
export function distanceToRiver(x: number, z: number) {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const a = RIVER[i];
    const b = RIVER[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const t = Math.min(
      1,
      Math.max(
        0,
        ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz),
      ),
    );
    const dx = x - (a.x + abx * t);
    const dz = z - (a.z + abz * t);
    const d2 = dx * dx + dz * dz;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/** A flat-topped mound: full height in the middle, steep-ish sides. */
function hillHeight(h: Hill, x: number, z: number) {
  const dx = x - h.x;
  const dz = z - h.z;
  const c = Math.cos(h.rot);
  const s = Math.sin(h.rot);
  const u = (dx * c + dz * s) / h.rx;
  const v = (-dx * s + dz * c) / h.rz;
  const d2 = u * u + v * v;
  return h.height / (1 + d2 * d2);
}

/** Gentle rolling of the ground, roughly ±3 m. */
export function undulation(x: number, z: number) {
  return (
    1.6 * Math.sin(x * 0.0021 + 1.3) * Math.cos(z * 0.0017 - 0.4) +
    0.9 * Math.sin((x + z) * 0.0043 + 2.1) +
    0.5 * Math.cos((x - z) * 0.0081)
  );
}

export const RIVER_BED = -6;

/**
 * Rome's hills rise only 30–40 m above the valleys: true to scale they vanish
 * from a bird's-eye view. Exaggerate them so the city reads as hilly.
 */
export const HILL_EXAGGERATION = 2;

/**
 * Ground height at (x, z). Pass the river distance if you already have it.
 */
export function heightAt(
  x: number,
  z: number,
  riverDistance = distanceToRiver(x, z),
) {
  let hills = 0;
  for (const h of HILLS) hills = Math.max(hills, hillHeight(h, x, z));
  hills *= HILL_EXAGGERATION;

  // Valley floor: a little above the water, rising slowly away from the river.
  const floor =
    3 + undulation(x, z) * 0.6 + smoothstep(300, 3000, riverDistance) * 8;

  // Cut the channel.
  const half = TIBER_WIDTH / 2;
  const bank = smoothstep(half + 25, half - 15, riverDistance);
  return floor + hills + (RIVER_BED - floor - hills) * bank;
}

/** 0 in the valleys, 1 on a hilltop (of the seven hills). */
export function hilliness(x: number, z: number) {
  let best = 0;
  for (const h of HILLS) {
    if (h.seven) best = Math.max(best, hillHeight(h, x, z) / h.height);
  }
  return best;
}

/* ------------------------------------------------------------------ grid */

/** Cells along each side of the terrain grid (about 28 m each). */
export const GRID_SEGMENTS = 320;
const STEP = WORLD_SIZE / GRID_SEGMENTS;
const HALF = WORLD_SIZE / 2;

/** The square fades to this flat height at its edges, to meet the plain. */
export const EDGE_HEIGHT = 11;
const EDGE_FADE = 700;
/**
 * Monument sites are levelled, with a flat margin one grid cell wide so no
 * triangle straddling the edge rises inside, then blend back to the slope.
 */
const SITE_MARGIN = 30;
const SITE_BLEND = 40;

type Grid = { heights: Float32Array; river: Float32Array; edge: Float32Array };
let grid: Grid | null = null;

/**
 * Heights at every terrain vertex, computed once. Vertex (ix, iz) sits at
 * x = -HALF + ix * STEP, z = -HALF + iz * STEP, index iz * (N + 1) + ix: the
 * same order as a PlaneGeometry rotated flat.
 */
export function groundGrid(): Grid {
  if (grid) return grid;
  const n = GRID_SEGMENTS + 1;
  const heights = new Float32Array(n * n);
  const river = new Float32Array(n * n);
  const edge = new Float32Array(n * n);
  // Each monument stands on a level terrace at the height of its centre, as
  // Roman builders cut and filled the hills for them.
  const sites = FOOTPRINTS.map((f) => ({ f, level: heightAt(f.x, f.z) }));
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const x = -HALF + ix * STEP;
      const z = -HALF + iz * STEP;
      const i = iz * n + ix;
      const r = distanceToRiver(x, z);
      const e = smoothstep(
        HALF - EDGE_FADE,
        HALF,
        Math.max(Math.abs(x), Math.abs(z)),
      );
      let h = heightAt(x, z, r);
      for (const { f, level } of sites) {
        const d = footprintDistance(f, x, z);
        if (d < SITE_MARGIN + SITE_BLEND) {
          h +=
            (level - h) *
            (1 - smoothstep(SITE_MARGIN, SITE_MARGIN + SITE_BLEND, d));
        }
      }
      heights[i] = h + (EDGE_HEIGHT - h) * e;
      river[i] = r;
      edge[i] = e;
    }
  }
  grid = { heights, river, edge };
  return grid;
}

/**
 * Interpolate a grid field exactly as the rendered triangles do, so things
 * placed with it sit on the visible surface.
 */
function sample(field: Float32Array, x: number, z: number, outside: number) {
  const gx = (x + HALF) / STEP;
  const gz = (z + HALF) / STEP;
  if (gx < 0 || gz < 0 || gx >= GRID_SEGMENTS || gz >= GRID_SEGMENTS) {
    return outside;
  }
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const n = GRID_SEGMENTS + 1;
  const a = field[iz * n + ix]; // (0, 0)
  const b = field[(iz + 1) * n + ix]; // (0, 1)
  const c = field[(iz + 1) * n + ix + 1]; // (1, 1)
  const d = field[iz * n + ix + 1]; // (1, 0)
  // PlaneGeometry splits each quad into (a, b, d) and (b, c, d).
  if (fx + fz <= 1) return a + (d - a) * fx + (b - a) * fz;
  return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}

/** Height of the rendered ground at (x, z). */
export function groundAt(x: number, z: number) {
  return sample(groundGrid().heights, x, z, EDGE_HEIGHT);
}

/** Approximate distance to the river's centre line, from the grid. */
export function riverDistanceAt(x: number, z: number) {
  return sample(groundGrid().river, x, z, 1e6);
}
