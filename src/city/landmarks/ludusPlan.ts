/**
 * The plan of the Ludus Magnus, the great gladiator school beside the
 * Colosseum, in the building's own frame: metres, the arena's long axis
 * along x, the street front (Via Labicana) at -z. Shared by the builder
 * (ludus.ts), the seats (walk/seats.ts) and the gladiators (people).
 *
 * After the remains and the Severan marble plan: an oval arena about 63 by
 * 42 m with a small cavea for some 3,000, in a courtyard with a fountain in
 * each corner, ringed by porticoes on two floors and the gladiators' cells
 * behind them on three.
 */
import type { Pt } from "../lib/geo";

/** The arena's semi-axes. */
export const LUDUS_A = 31.5;
export const LUDUS_B = 21;

/** The arena floor's sand, and the wall round it. */
export const SAND = 0.2;
export const PODIUM = 2.2;

/**
 * The seats: nine rows climbing outwards, each low enough to step up. The
 * first row starts on top of the arena wall.
 */
export const ROWS = 9;
export const RISE = 0.42;
export const RUN = 0.75;
/** Depth of the arena wall's top, part of the first row. */
export const FRONT = 0.8;
/** The back of the top row, the outer wall, and the parapet above it. */
export const CAVEA_BACK = FRONT + ROWS * RUN;
export const CAVEA_OUT = CAVEA_BACK + 0.75;
export const CAVEA_TOP = PODIUM + ROWS * RISE;
export const PARAPET = 1;

/** The stepped section through the seats, [offset out from the arena, height]. */
export const CAVEA: Pt[] = (() => {
  const p: Pt[] = [[0, 0]];
  for (let i = 0; i < ROWS; i++) {
    const y = PODIUM + (i + 1) * RISE;
    p.push([i === 0 ? 0 : FRONT + i * RUN, y]);
    p.push([FRONT + (i + 1) * RUN, y]);
  }
  p.push([CAVEA_OUT, CAVEA_TOP], [CAVEA_OUT, 0]);
  return p;
})();

/** The row under offset o, if any: its height and its front edge. */
export function rowAt(o: number) {
  if (o < 0 || o >= CAVEA_BACK) return null;
  const i = o < FRONT + RUN ? 0 : Math.floor((o - FRONT) / RUN);
  return {
    i,
    y: PODIUM + (i + 1) * RISE,
    front: i === 0 ? 0 : FRONT + i * RUN,
    rise: RISE,
  };
}

/** Gates through the seats at both ends of the long axis. */
export const GATE_WIDTH = 4;
export const GATES = [0, Math.PI];

/**
 * Stairs up the outside of the seats at both ends of the short axis, to a
 * gap in the parapet onto the top row.
 */
export const STAIR_WIDTH = 2;
export const STAIR_GAP = 2.2;
export const STAIRS = [Math.PI / 2, -Math.PI / 2];

/** The courtyard's half-extents, the portico's depth and the cells'. */
export const COURT = { x: 46, z: 35 };
export const PORTICO = 4.5;
export const CELL = 5;
export const OUTER = {
  x: COURT.x + PORTICO + CELL,
  z: COURT.z + PORTICO + CELL,
};

/** Floors: the portico's roof is the upper gallery's floor. */
export const STOREY = [0, 5.5, 9.5];
export const EAVES = 13.5;

/** Training posts (pali) in the arena, local [x, z]. */
export const PALI: Pt[] = [
  [-18, -9],
  [-18, 9],
  [18, -9],
  [18, 9],
];

/* ----------------------------------------------------------- ellipse */

export function ellipseNormal(t: number): Pt {
  const nx = LUDUS_B * Math.cos(t);
  const nz = LUDUS_A * Math.sin(t);
  const l = Math.hypot(nx, nz);
  return [nx / l, nz / l];
}

export function ellipsePoint(t: number, o = 0): Pt {
  const [nx, nz] = ellipseNormal(t);
  return [LUDUS_A * Math.cos(t) + nx * o, LUDUS_B * Math.sin(t) + nz * o];
}

export function ellipseTangent(t: number): Pt {
  const [nx, nz] = ellipseNormal(t);
  return [-nz, nx];
}

/** Metres along the curve at offset o per unit of t. */
export function speedAt(t: number, o: number) {
  const e = 1e-4;
  const [ax, az] = ellipsePoint(t - e, o);
  const [bx, bz] = ellipsePoint(t + e, o);
  return Math.hypot(bx - ax, bz - az) / (2 * e);
}

/** The (t, o) of a local point: its foot on the arena's edge, and how far out. */
export function locate(x: number, z: number) {
  let t = Math.atan2(z / LUDUS_B, x / LUDUS_A);
  for (let k = 0; k < 12; k++) {
    const ex = LUDUS_A * Math.cos(t);
    const ez = LUDUS_B * Math.sin(t);
    const dx = -LUDUS_A * Math.sin(t);
    const dz = LUDUS_B * Math.cos(t);
    const f = (x - ex) * dx + (z - ez) * dz;
    const df = -(dx * dx + dz * dz) + (x - ex) * -ex + (z - ez) * -ez;
    if (Math.abs(df) < 1e-9) break;
    t -= f / df;
  }
  const [px, pz] = ellipsePoint(t);
  const [nx, nz] = ellipseNormal(t);
  return { t, o: (x - px) * nx + (z - pz) * nz };
}

/** Half the gap in t for a width w measured at offset o. */
export function halfGap(t: number, w: number, o = 0) {
  return w / 2 / speedAt(t, o);
}
