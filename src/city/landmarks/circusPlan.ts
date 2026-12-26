/**
 * The plan of the Circus Maximus, as numbers, in its own frame: metres, the
 * starting gates at -x, the curved end at +x. The builder draws from it
 * (arenas.ts), the crowd and the player sit by it, and the chariots keep
 * inside it (circus/race.ts). No three.js.
 */
export const TRACK = { length: 600, width: 80 };
export const CAVEA = 30;
export const HEIGHT = 26;
const HALF = TRACK.width / 2;
/** The gates' line, and where the curve at the far end begins. */
export const GATES_X = -TRACK.length / 2;
export const CURVE_X = TRACK.length / 2 - HALF;
/** The track's surface. */
export const TRACK_Y = 0.35;

/** The central barrier: its middle along the track, and its size. */
export const SPINA = {
  x: (GATES_X + CURVE_X) / 2 + 10,
  length: TRACK.length * 0.6,
  width: 8,
};

/** Ranks of stone benches, climbing outwards from (o0, y0) to (o1, y1). */
const BANKS = [
  { o0: 1.5, y0: 4.2, o1: 12, y1: 11.7, steps: 18 },
  { o0: 12.6, y0: 13, o1: 24, y1: 21.3, steps: 20 },
  { o0: 24.6, y0: 22.4, o1: 30, y1: 25.5, steps: 8 },
];

export type Row = {
  bank: number;
  /** The front edge, and how deep and high each step is. */
  front: number;
  depth: number;
  rise: number;
  y: number;
  /** The lowest of its bank: nothing below it for the feet. */
  first: boolean;
};

export const ROWS: Row[] = BANKS.flatMap((b, bank) => {
  const depth = (b.o1 - b.o0) / b.steps;
  const rise = (b.y1 - b.y0) / b.steps;
  return Array.from({ length: b.steps }, (_, i) => ({
    bank,
    front: b.o0 + i * depth,
    depth,
    rise,
    y: b.y0 + i * rise,
    first: i === 0,
  }));
});

/** The seating's cross-section, outwards from the track. */
export const CIRCUS_SEATING: [number, number][] = [
  [0, 0],
  [0, 3.5],
  [1.5, 3.5],
  ...ROWS.flatMap((r): [number, number][] => [
    [r.front, r.y],
    [r.front + r.depth, r.y],
  ]),
  [CAVEA, HEIGHT],
];

/** The row underfoot at `o` metres out from the track's edge. */
export function circusRow(o: number) {
  return ROWS.find((r) => o >= r.front && o < r.front + r.depth) ?? null;
}

/** How far out from the track's edge a local point is, and which way is out. */
export function outFrom(x: number, z: number) {
  if (x <= CURVE_X) {
    const s = z < 0 ? -1 : 1;
    return { o: Math.abs(z) - HALF, nx: 0, nz: s };
  }
  const d = Math.hypot(x - CURVE_X, z) || 1;
  return { o: d - HALF, nx: (x - CURVE_X) / d, nz: z / d };
}
