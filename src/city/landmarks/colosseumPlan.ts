/**
 * The plan of the Colosseum, as numbers: the arena ellipse and everything
 * measured outwards from it, the stepped seating, the walls under it, the
 * gates and the vomitoria. No three.js: the builder draws from it (arenas.ts)
 * and the walker reads it to find a seat.
 *
 * Positions are given as (t, o): t is the angle parameter of the arena
 * ellipse, o the distance outwards along its normal. Heights are above the
 * levelled terrace. Local frame: x along the long axis, z along the short.
 */
import type { Pt } from "../lib/geo";

/** Arena semi-axes, in metres. */
export const ARENA_A = 43.5;
export const ARENA_B = 27.5;

/** Where the outer wall's inner face stands, and its arcade's centre line. */
export const OUTER_INNER = 49.9;
export const FACADE = 51.2;
export const FACADE_BAYS = 80;

/** The arena floor, raised on boards over the hypogeum. */
export const SAND = 0.35;
/** The podium for the senators: a terrace behind the arena wall. */
export const PODIUM = { o: 2.5, y: 4.2 };

/** One rank of seats: from (o0, y0) up to (o1, y1) in steps of about 0.4 m. */
export type Tier = {
  name: string;
  o0: number;
  y0: number;
  o1: number;
  y1: number;
  steps: number;
};

/**
 * The four ranks (maeniana), divided by walls (baltei) a man's height or
 * more, so each class kept to its own: senators' podium, then knights, then
 * citizens, then the poor and the women at the top.
 */
export const TIERS: Tier[] = [
  { name: "maenianum primum", o0: 2.5, y0: 4.6, o1: 16, y1: 13, steps: 21 },
  {
    name: "maenianum secundum imum",
    o0: 17,
    y0: 15,
    o1: 29,
    y1: 23,
    steps: 20,
  },
  {
    name: "maenianum secundum summum",
    o0: 30,
    y0: 25.5,
    o1: 40,
    y1: 32,
    steps: 16,
  },
  {
    name: "maenianum summum",
    o0: 41,
    y0: 35,
    o1: OUTER_INNER,
    y1: 41,
    steps: 15,
  },
];

const run = (t: Tier) => (t.o1 - t.o0) / t.steps;
const rise = (t: Tier) => (t.y1 - t.y0) / t.steps;

/**
 * The seating's cross-section, outwards from the arena: the arena wall, the
 * podium, then each tier as treads and risers, the walls between them, and
 * the top of the outer wall.
 */
export const SEATING: [number, number][] = (() => {
  const p: [number, number][] = [
    [-0.01, 0],
    [0, PODIUM.y],
    [PODIUM.o, PODIUM.y],
  ];
  for (const t of TIERS) {
    // Up from the walkway (or the podium) to the first tread.
    p.push([t.o0, t.y0]);
    for (let i = 0; i < t.steps; i++) {
      const o = t.o0 + (i + 1) * run(t);
      p.push([o, t.y0 + i * rise(t)]);
      p.push([o, t.y0 + (i + 1) * rise(t)]);
    }
    // The walkway (praecinctio) behind the top row, before the next wall.
    if (t.o1 < OUTER_INNER) p.push([t.o1 + 1, t.y1]);
  }
  p.push([OUTER_INNER, 44]);
  return p;
})();

/** The seat (or walkway) surface's height at o: the tread underfoot. */
export function seatHeight(o: number) {
  let y = 0;
  for (let i = 0; i < SEATING.length - 1; i++) {
    const [oa, ya] = SEATING[i];
    const [ob, yb] = SEATING[i + 1];
    if (o < oa) break;
    // Treads are flat; on a riser, the lower tread counts.
    if (o >= oa && o < ob) return ya === yb ? ya : Math.min(ya, yb);
    y = yb;
  }
  return y;
}

/** The part of the seating cross-section between o0 and o1. */
export function seatingSlice(o0: number, o1: number) {
  return SEATING.filter(([o]) => o >= o0 - 1e-6 && o <= o1 + 1e-6);
}

/** The tread a point at o stands over, for sitting down on it. */
export function treadAt(o: number) {
  for (const t of TIERS) {
    if (o < t.o0 || o >= t.o1) continue;
    const i = Math.floor((o - t.o0) / run(t));
    return {
      tier: t,
      /** The tread's height, and its front edge (towards the arena). */
      y: t.y0 + i * rise(t),
      front: t.o0 + i * run(t),
      depth: run(t),
      rise: rise(t),
    };
  }
  return null;
}

/* ----------------------------------------------------------- ellipse */

export function ellipsePoint(t: number, o = 0): Pt {
  const [nx, nz] = ellipseNormal(t);
  return [ARENA_A * Math.cos(t) + nx * o, ARENA_B * Math.sin(t) + nz * o];
}

/** Outward unit normal at t. */
export function ellipseNormal(t: number): Pt {
  const nx = ARENA_B * Math.cos(t);
  const nz = ARENA_A * Math.sin(t);
  const l = Math.hypot(nx, nz);
  return [nx / l, nz / l];
}

/** Unit tangent at t, in the direction of increasing t. */
export function ellipseTangent(t: number): Pt {
  const [nx, nz] = ellipseNormal(t);
  return [-nz, nx];
}

/** Metres travelled along the curve at offset o per unit of t. */
export function speedAt(t: number, o: number) {
  const e = 1e-4;
  const [ax, az] = ellipsePoint(t - e, o);
  const [bx, bz] = ellipsePoint(t + e, o);
  return Math.hypot(bx - ax, bz - az) / (2 * e);
}

/** The (t, o) of a local point: its foot on the arena ellipse, and how far out. */
export function locate(x: number, z: number) {
  let t = Math.atan2(z / ARENA_B, x / ARENA_A);
  for (let k = 0; k < 12; k++) {
    // Newton's method on (P - E(t)) · E'(t) = 0.
    const ex = ARENA_A * Math.cos(t);
    const ez = ARENA_B * Math.sin(t);
    const dx = -ARENA_A * Math.sin(t);
    const dz = ARENA_B * Math.cos(t);
    const f = (x - ex) * dx + (z - ez) * dz;
    const df = -(dx * dx + dz * dz) + (x - ex) * -ex + (z - ez) * -ez;
    if (Math.abs(df) < 1e-9) break;
    t -= f / df;
  }
  const [px, pz] = ellipsePoint(t);
  const [nx, nz] = ellipseNormal(t);
  return { t, o: (x - px) * nx + (z - pz) * nz };
}

/**
 * Where t starts so that an arcade of `bays` equal bays at offset o has a
 * bay centred on the long axis (t = 0), as the main entrances were.
 */
export function bayCentredStart(o: number, bays: number) {
  // The curve's length, then walk back half a bay from t = 0.
  const n = 2048;
  let total = 0;
  for (let i = 0; i < n; i++) total += speedAt((i / n) * Math.PI * 2, o);
  total *= (Math.PI * 2) / n;
  const half = total / bays / 2;
  let t = 0;
  let s = 0;
  const dt = 1e-4;
  while (s < half) {
    s += speedAt(t, o) * dt;
    t -= dt;
  }
  return t;
}

/* --------------------------------------------------- what's under the seats */

/** The four gates into the arena, on the axes. */
export const GATES = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((t) => ({
  t,
  width: 4.4,
}));

/**
 * Arcaded ring walls under the seating, dividing it into the corridors that
 * ran round the building. Each is drawn as `bays` arches by angle, a multiple
 * of 16 so gates and vomitoria fall on bay centres.
 */
export const RINGS = [
  { o: 8, depth: 1, bays: 48, arch: { w: 2.6, h: 3.6 } },
  { o: 22, depth: 1.1, bays: 64, arch: { w: 3.2, h: 5.5 } },
  { o: 38.5, depth: 1.2, bays: 64, arch: { w: 3.6, h: 7 } },
  { o: 46, depth: 1.2, bays: 80, arch: { w: 3.8, h: 7.2 } },
].map((r) => ({ ...r, top: seatHeight(r.o - r.depth / 2) - 0.03 }));

/**
 * A vomitorium: a passage from a stair under the seats out onto a tier,
 * through a gap cut in the seating where there isn't headroom above it.
 */
export type Vomitorium = {
  t: number;
  tier: Tier;
  /** Floor height of the passage, and where it runs from and to. */
  floor: number;
  from: number;
  to: number;
  /** Where the seating is cut away above it. */
  cut: number;
  /** The ring wall it passes through, by index into RINGS. */
  ring: number;
  /** The stair up to it, along the corridor behind that ring. */
  stair: { o0: number; o1: number };
};

export const PASSAGE_WIDTH = 3;
const HEADROOM = 2.4;

function cutFor(tier: Tier) {
  // Treads whose height leaves too little room overhead are cut away.
  const k = Math.ceil(HEADROOM / rise(tier));
  return tier.o0 + k * run(tier);
}

export const VOMITORIA: Vomitorium[] = [
  // Eight onto the lowest rank, between the gates.
  ...Array.from({ length: 8 }, (_, k) => ({
    t: ((2 * k + 1) * Math.PI) / 8,
    tier: TIERS[0],
    floor: TIERS[0].y0,
    from: PODIUM.o,
    to: 10.6,
    cut: cutFor(TIERS[0]),
    ring: 0,
    stair: { o0: 8.5, o1: 10.6 },
  })),
  // Four onto the second, from the corridor beyond the second ring.
  ...Array.from({ length: 4 }, (_, k) => ({
    t: ((2 * k + 1) * Math.PI) / 4,
    tier: TIERS[1],
    floor: TIERS[1].y0,
    from: TIERS[1].o0,
    to: 24.7,
    cut: cutFor(TIERS[1]),
    ring: 1,
    stair: { o0: 22.55, o1: 24.7 },
  })),
];

/** Half the passage's width, in t, at offset o. */
export function halfWidthT(v: { t: number }, o: number) {
  return PASSAGE_WIDTH / 2 / speedAt(v.t, o);
}

/** Steps of the stair up to a vomitorium: rise and tread. */
export const STAIR = { rise: 0.38, tread: 0.42 };
