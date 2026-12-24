/**
 * The head of Xeus, sculpted to his portrait (scripts/art/xeus.png).
 *
 * Everything is measured in the portrait's own pixels. He is painted turned
 * TURN to his left, so a point of the head at (x, z), with z towards his
 * nose and x towards his left, is seen in the picture at
 *
 *   px = AXIS + x cos TURN + z sin TURN
 *
 * and at its own height, py. The numbers below were found by reading the
 * outlines and edges off the picture and solving that for depth, so that
 * from the painter's angle the model fills the very outline that was drawn;
 * and the face is the drawing itself (face.webp), laid on from that angle.
 * The side of him that the painter could not see is the other's mirror image.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { Clay, type P, type Ramp } from "./clay";

/** Metres to a pixel of the portrait. */
export const PIXEL = 0.0024;
export const TURN = (42 * Math.PI) / 180;
const AXIS = 190;
const COS = Math.cos(TURN);
const SIN = Math.sin(TURN);
/** The height, in the picture, that the head turns about: under the jaw. */
const PIVOT = 250;
/** What face.webp shows of the picture (as in scripts/build-xeus.mjs). */
const FACE = { left: 150, top: 95, width: 150, height: 170 };

/** From the picture's measures to the model's: metres, y up. */
const to = (x: number, py: number, z: number): P => [
  x * PIXEL,
  (PIVOT - py) * PIXEL,
  z * PIXEL,
];

/* --------------------------------------------------------------- the face */

/**
 * Half of him, level by level from the brow down: [x, z] from the middle of
 * the face round to the back of the head.
 */
const LEVELS: [number, [number, number][]][] = [
  [
    98,
    [
      [0, 60],
      [14, 61],
      [30, 58],
      [42, 42],
      [44, 22],
      [42, -4],
      [30, -24],
      [0, -30],
    ],
  ],
  [
    109,
    [
      [0, 70],
      [14, 72],
      [32, 74],
      [49, 58],
      [51, 34],
      [48, 0],
      [34, -26],
      [0, -32],
    ],
  ],
  [
    122,
    [
      [0, 69],
      [14, 72],
      [32, 78],
      [52, 64],
      [54, 36],
      [50, 0],
      [36, -28],
      [0, -34],
    ],
  ],
  [
    132,
    [
      [0, 68],
      [14, 67],
      [32, 74],
      [51, 64],
      [55, 38],
      [51, 0],
      [37, -30],
      [0, -36],
    ],
  ],
  [
    142,
    [
      [0, 70],
      [13, 68],
      [31, 70],
      [50, 62],
      [56, 39],
      [53, 2],
      [38, -30],
      [0, -38],
    ],
  ],
  [
    152,
    [
      [0, 77],
      [12, 75],
      [29, 75],
      [48, 66],
      [57, 38],
      [57, 2],
      [41, -30],
      [0, -44],
    ],
  ],
  [
    162,
    [
      [0, 95],
      [12, 92],
      [28, 87],
      [47, 72],
      [56, 37],
      [56, 2],
      [40, -29],
      [0, -42],
    ],
  ],
  [
    172,
    [
      [0, 103],
      [14, 100],
      [29, 96],
      [49, 71],
      [56, 36],
      [55, 2],
      [39, -28],
      [0, -41],
    ],
  ],
  [
    183,
    [
      [0, 103],
      [15, 103],
      [30, 101],
      [51, 67],
      [56, 34],
      [54, 0],
      [38, -28],
      [0, -40],
    ],
  ],
  [
    200,
    [
      [0, 106],
      [15, 106],
      [30, 105],
      [52, 63],
      [56, 32],
      [52, -2],
      [37, -28],
      [0, -40],
    ],
  ],
  [
    212,
    [
      [0, 113],
      [15, 113],
      [30, 111],
      [52, 62],
      [55, 30],
      [50, -4],
      [36, -28],
      [0, -40],
    ],
  ],
  [
    222,
    [
      [0, 112],
      [15, 111],
      [30, 107],
      [51, 61],
      [54, 28],
      [48, -6],
      [35, -28],
      [0, -39],
    ],
  ],
  [
    230,
    [
      [0, 114],
      [15, 114],
      [29, 109],
      [49, 60],
      [53, 26],
      [46, -8],
      [34, -28],
      [0, -39],
    ],
  ],
  [
    238,
    [
      [0, 121],
      [15, 120],
      [28, 112],
      [46, 58],
      [51, 24],
      [44, -9],
      [33, -28],
      [0, -39],
    ],
  ],
  [
    246,
    [
      [0, 113],
      [14, 111],
      [26, 100],
      [42, 54],
      [47, 22],
      [41, -10],
      [32, -28],
      [0, -39],
    ],
  ],
  [
    255,
    [
      [0, 84],
      [13, 82],
      [23, 74],
      [36, 46],
      [41, 18],
      [37, -10],
      [30, -28],
      [0, -38],
    ],
  ],
  [
    258,
    [
      [0, 20],
      [8, 20],
      [14, 18],
      [20, 14],
      [24, 8],
      [22, -8],
      [18, -18],
      [0, -24],
    ],
  ],
];

/** The face: positions, and where on face.webp each point is painted. */
export function faceGeometry() {
  const pos: number[] = [];
  const uv: number[] = [];
  const put = (
    side: 1 | -1,
    [x, z]: [number, number],
    py: number,
    seen: boolean,
    behind: boolean,
  ) => {
    pos.push(...to(side * x, py, z));
    if (behind) {
      // Past the ears there is only shadow: a corner of the picture is that.
      uv.push(0.98, 0.99);
      return;
    }
    const px = AXIS + (seen ? side : -1) * x * COS + z * SIN;
    uv.push(
      Math.min(0.995, Math.max(0.005, (px - FACE.left) / FACE.width)),
      1 - Math.min(0.995, Math.max(0.005, (py - FACE.top) / FACE.height)),
    );
  };
  for (let i = 0; i < LEVELS.length - 1; i++) {
    const [y0, up] = LEVELS[i];
    const [y1, low] = LEVELS[i + 1];
    for (let k = 0; k < up.length - 1; k++) {
      for (const side of [-1, 1] as const) {
        // His left side: what the painter saw of it, round to the temple at
        // the eyes and the edge of the muzzle below them.
        const seen = side < 0 || k < (y0 < 150 ? 3 : 2);
        const quad: [[number, number], number][] = [
          [up[k], y0],
          [low[k], y1],
          [low[k + 1], y1],
          [up[k + 1], y0],
        ];
        const order = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const j of order) put(side, quad[j][0], quad[j][1], seen, k > 4);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  return g;
}

/* ---------------------------------------------------------------- the hat */

/** Light, middle and shadow of each stripe, from the picture. */
const WOOL: Record<string, [string, string, string]> = {
  hem: ["#3f4445", "#2a2d2e", "#050606"],
  red: ["#ff2a36", "#e3202b", "#7a0000"],
  gold: ["#ffc600", "#e6a800", "#855a08"],
  green: ["#00a651", "#009247", "#006a28"],
  crown: ["#3f4445", "#34383a", "#0a0b0b"],
};

/** Rings round the hat: height before and behind, middle, radius. */
const HAT: { front: number; back: number; z: number; r: number }[] = [
  { front: 106, back: 168, z: 14, r: 62.5 },
  { front: 97, back: 158, z: 13, r: 63 },
  { front: 77, back: 137, z: 2, r: 60 },
  { front: 57, back: 113, z: -14, r: 55 },
  { front: 42, back: 92, z: -26, r: 47 },
  { front: 29, back: 66, z: -36, r: 37 },
  { front: 25, back: 48, z: -44, r: 20 },
];
const ROUND = 48;

function hat(clay: Clay) {
  const ring = (i: number, teeth: number): P[] => {
    const h = HAT[i];
    return Array.from({ length: ROUND }, (_, k) => {
      const t = (k / ROUND) * Math.PI * 2;
      // Level over the brow, then falling away behind the ears.
      const fall = ((1 - Math.cos(t)) / 2) ** (i < 2 ? 1.35 : 1.1);
      const jag = k % 2 ? teeth : -teeth;
      return to(
        h.r * Math.sin(t),
        h.front + (h.back - h.front) * fall + jag,
        h.z + h.r * Math.cos(t),
      );
    });
  };
  const stripes = [
    ["crown", 6, 5],
    ["crown", 5, 4],
    ["green", 4, 3],
    ["gold", 3, 2],
    ["red", 2, 1],
    ["hem", 1, 0],
  ] as const;
  /** The stripes meet in a line of stitches. */
  const tooth = (i: number) => (i > 0 && i < 5 ? 1.1 : 0);
  for (const [wool, up, low] of stripes) {
    const [light, middle, shade] = WOOL[wool];
    clay.loft([ring(up, tooth(up)), ring(low, tooth(low))], (_, k) => {
      const t = Math.abs(((k + 0.5) / ROUND) * 2 - 1);
      // Lit before, dark from the temples back, with a hard edge between.
      const from = (1 - t) * 180;
      return from < 24 ? light : from < 50 ? middle : shade;
    });
  }
  // Its lining, seen from below.
  const inner = ring(0, 0);
  clay.loft([inner, inner.map(() => to(0, 122, 6))], "#050606");
  const top = ring(6, 0);
  clay.loft([top.map(() => to(0, 24, -46)), top], "#34383a");
}

/* --------------------------------------------------------- the dreadlocks */

const ROPE: Ramp = ["#060606", "#141314", "#232123", "#3a363a", "#4a454a"];

function locks(clay: Clay) {
  // Out of the hat's crown, up over and down behind, gathered in a bunch.
  const many = 17;
  for (let i = 0; i < many; i++) {
    const s = (i / (many - 1)) * 2 - 1;
    const spin = (i * 0.618) % 1;
    const out = 30 * s;
    const high = 34 * (1 - s * s * 0.75);
    const far = -104 - 26 * spin * (1 - s * s * 0.5);
    clay.tube(
      [
        to(out * 0.4, 36, -34),
        to(out * 0.75, 40 - high * 0.72, -52 - 8 * spin),
        to(out * 1.05, 46 - high * 0.7, -76 - 12 * spin),
        to(out * 1.2, 62 - high * 0.4, far + 14),
        to(out * 1.15, 82 - high * 0.1 + 10 * spin, far + 4),
        to(out * 0.95, 98 + 12 * spin, far + 16),
      ],
      [7, 8.5, 9, 8.5, 7.5, 4].map((r) => r * PIXEL),
      ROPE,
      6,
    );
  }
  // The dark between them.
  const heart = [
    [30, 6, -60],
    [44, 27, -70],
    [66, 34, -80],
    [90, 25, -82],
    [104, 5, -80],
  ].map(([py, r, z]) =>
    Array.from({ length: 10 }, (_, k) => {
      const t = (k / 10) * Math.PI * 2;
      return to(r * 1.05 * Math.sin(t), py, z + r * Math.cos(t));
    }),
  );
  clay.loft(heart, "#080808");
  // The few that hang loose.
  const loose: P[][] = [
    [
      to(-10, 78, -116),
      to(-12, 120, -124),
      to(-12, 160, -124),
      to(-10, 196, -120),
    ],
    [to(14, 80, -112), to(18, 116, -120), to(17, 150, -120), to(15, 176, -116)],
    [
      to(-26, 84, -96),
      to(-28, 112, -92),
      to(-27, 134, -92),
      to(-28, 141, -100),
    ],
    [to(30, 84, -94), to(33, 112, -96), to(32, 136, -94)],
  ];
  for (const path of loose)
    clay.tube(
      path,
      path.map((_, i) => (i ? 5 : 6) * PIXEL),
      ROPE,
      5,
    );
}

/* ------------------------------------------------------ cigar and the neck */

/** The cigar's lit end, for its smoke. */
export const EMBER = new Vector3(...to(14, 220, 194));

function cigar(clay: Clay) {
  const from = [3, 226.5, 104];
  const end = [14, 221, 192];
  const point = (u: number): P =>
    to(
      from[0] + (end[0] - from[0]) * u,
      from[1] + (end[1] - from[1]) * u,
      from[2] + (end[2] - from[2]) * u,
    );
  const leaf: Ramp = ["#2a1614", "#4a2b26", "#6b4540", "#7a5650"];
  clay.tube(
    [0, 0.3, 0.58].map(point),
    [7.5, 9, 9.6].map((r) => r * PIXEL),
    leaf,
    9,
  );
  const ash = [
    "#0c0b0b",
    "#3b3536",
    "#6f6668",
    "#1b1819",
    "#8b8284",
    "#2a2526",
  ];
  clay.tube(
    [0.57, 0.66, 0.75, 0.84, 0.93, 1].map(point),
    [10, 10.2, 10, 10, 9, 5.5].map((r) => r * PIXEL),
    (i, k) => ash[(i * 5 + k * 7 + ((i * k) % 3)) % ash.length],
    9,
  );
}

function neck(clay: Clay) {
  const ring = (py: number, r: number, z: number) =>
    Array.from({ length: 10 }, (_, k) => {
      const t = ((k + 0.5) / 10) * Math.PI * 2;
      return to(r * 1.05 * Math.sin(t), py, z + r * Math.cos(t));
    });
  clay.loft(
    [ring(206, 42, 0), ring(238, 41, -2), ring(262, 43, -6), ring(300, 52, -8)],
    ["#0a0e0e", "#171b1b", "#00313a", "#123c3a"],
  );
}

/** All of the head that is not the face. */
export function headGeometry() {
  const clay = new Clay();
  hat(clay);
  locks(clay);
  cigar(clay);
  neck(clay);
  return clay.geometry();
}
