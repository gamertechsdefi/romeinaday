/**
 * The Emporium's river front: the stone quay below the Aventine where the
 * grain barges tie up, and the route they take up the Tiber from Portus.
 */
import { HORREA } from "../data/city";
import { TIBER_WIDTH } from "../data/layout";
import { tiberCurve } from "../world/heightfield";

/** Height of the quay's paving, above the water. */
export const QUAY_TOP = 1.4;
/** The quay runs between these distances from the river's centre line. */
export const QUAY_INNER = TIBER_WIDTH / 2 - 2;
export const QUAY_OUTER = TIBER_WIDTH / 2 + 15;
/** Where barges tie up, off the quay's face. */
export const MOORING = TIBER_WIDTH / 2 - 9;
/** Barges going upstream (laden) and down (empty) keep to these lanes. */
export const LANE_UP = 16;
export const LANE_DOWN = -18;

export type RiverPoint = {
  x: number;
  z: number;
  /** Unit vector across the river, pointing to the Emporium's bank. */
  nx: number;
  nz: number;
  /** Unit vector downstream. */
  tx: number;
  tz: number;
};

const SAMPLES = 900;
const points = tiberCurve.getSpacedPoints(SAMPLES);

function riverPoint(i: number): RiverPoint {
  const p = points[i];
  const q = points[Math.min(SAMPLES, i + 1)];
  const o = points[Math.max(0, i - 1)];
  const tx = q.x - o.x;
  const tz = q.z - o.z;
  const l = Math.hypot(tx, tz) || 1;
  // Across the river, towards the warehouses.
  let nx = -tz / l;
  let nz = tx / l;
  if (nx * (HORREA.x - p.x) + nz * (HORREA.z - p.z) < 0) {
    nx = -nx;
    nz = -nz;
  }
  return { x: p.x, z: p.z, nx, nz, tx: tx / l, tz: tz / l };
}

/** River points beside the Emporium, upstream end first. */
export const QUAY: RiverPoint[] = (() => {
  const out: RiverPoint[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const p = points[i];
    if (Math.hypot(p.x - HORREA.x, p.z - HORREA.z) < HORREA.r + 60) {
      out.push(riverPoint(i));
    }
  }
  return out;
})();

/** The barges' route: from the south edge of the map up to the quay's middle. */
export const BARGE_ROUTE: RiverPoint[] = (() => {
  const mid = QUAY[Math.floor(QUAY.length / 2)];
  let from = 0;
  for (let i = 0; i <= SAMPLES; i++) {
    if (points[i].x === mid.x && points[i].z === mid.z) from = i;
  }
  const out: RiverPoint[] = [];
  // Downstream of the Emporium only, so they pass under no bridge.
  for (let i = SAMPLES; i >= from; i--) out.push(riverPoint(i));
  return out;
})();
