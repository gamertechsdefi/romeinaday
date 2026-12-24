/**
 * What Xeus wears and sits on, in the same painted facets as his head: the
 * black jacket and its lime stripes from his portrait, and over it what made
 * an emperor: the purple mantle worked with gold, and an eagle-topped
 * sceptre. In metres; he faces +z, his right arm at -x.
 */
import { Matrix4 } from "three";
import { Clay, type P, type Paint, type Ramp } from "./clay";

const JACKET: Ramp = ["#060708", "#0e0f11", "#17191b", "#1f2123", "#292b2e"];
const LIME: Ramp = ["#5f6a00", "#8a9600", "#b2bf00", "#c9d600"];
const PURPLE: Ramp = ["#24082f", "#3a0f4b", "#541a6a", "#702a89", "#8c40a5"];
export const GOLD: Ramp = [
  "#6d4708",
  "#a8730f",
  "#dba21f",
  "#efbc38",
  "#fbd45c",
];
const WOOL: Ramp = ["#81735c", "#b3a485", "#dccfb0", "#f3ead2"];
const HIDE: Ramp = ["#00262d", "#00454f", "#00776e", "#12b09b"];
const IVORY: Ramp = ["#8f8265", "#cfc29d", "#f3ead2"];

/** Where the head turns, above the feet; and how much lower when seated. */
export const NECK = 1.55;
export const SEATED = 0.4;
/** The right shoulder, which the arm turns about. */
export const SHOULDER: P = [-0.25, 1.34, -0.01];

const angle = (deg: number) => (deg * Math.PI) / 180;

/** Part of a ring round him, `from` and `to` in degrees, 0 before him. */
function arc(
  y: number,
  rx: number,
  rz: number,
  z: number,
  from: number,
  to: number,
  n: number,
  fold = 0,
  folds = 9,
): P[] {
  return Array.from({ length: n }, (_, k) => {
    const t = angle(from + ((to - from) * k) / (to - from === 360 ? n : n - 1));
    const r = 1 + fold * Math.cos(t * folds);
    return [rx * r * Math.sin(t), y, z + rz * r * Math.cos(t)];
  });
}

/** The letters across his chest, as strokes on a grid 4 wide and 5 high. */
const LETTERS: Record<string, [number, number, number, number][]> = {
  P: [
    [0, 0, 0, 5],
    [0, 5, 3, 5],
    [3, 5, 3, 2.5],
    [3, 2.5, 0, 2.5],
  ],
  R: [
    [0, 0, 0, 5],
    [0, 5, 3, 5],
    [3, 5, 3, 2.5],
    [3, 2.5, 0, 2.5],
    [1, 2.5, 3.2, 0],
  ],
  I: [[1.5, 0, 1.5, 5]],
  M: [
    [0, 0, 0, 5],
    [0, 5, 2, 2],
    [2, 2, 4, 5],
    [4, 5, 4, 0],
  ],
};

function jacket(clay: Clay) {
  const n = 20;
  const ring = (y: number, rx: number, rz: number, z: number) =>
    arc(y, rx, rz, z, 9, 369, n);
  const rings = [
    ring(1.53, 0.1, 0.1, -0.01),
    ring(1.45, 0.115, 0.115, -0.01),
    ring(1.42, 0.185, 0.13, -0.01),
    ring(1.375, 0.265, 0.15, 0),
    ring(1.3, 0.285, 0.17, 0.01),
    ring(1.2, 0.28, 0.18, 0.015),
    ring(1.06, 0.265, 0.17, 0.01),
    ring(0.94, 0.26, 0.165, 0),
  ];
  // Lime over the shoulders, as in the portrait, black for the rest.
  const lime = (i: number, k: number) => {
    const t = Math.abs((((k + 0.5) / n) * 360 + 9 + 180) % 360) - 180;
    const off = Math.abs(t);
    return (i === 3 || i === 4) && off > 38 && off < 150;
  };
  clay.loft(rings, (i, k) => (lime(i, k) ? LIME : JACKET));
  // Dashes round the collar, two and two.
  for (const [t, y] of [
    [-62, 1.5],
    [-52, 1.485],
    [-42, 1.47],
    [18, 1.485],
    [30, 1.495],
  ]) {
    const at = (d: number, h: number): P => {
      const a = angle(t + d);
      return [0.121 * Math.sin(a), h, -0.01 + 0.121 * Math.cos(a)];
    };
    clay.quad(
      at(-5, y + 0.018),
      at(-3, y - 0.022),
      at(3, y - 0.012),
      at(1, y + 0.028),
      "#c9d600",
    );
  }
  // The name of his house across the chest; the mantle hides the end of it.
  const size = 0.021;
  const front = (x: number, y: number): P => {
    const rz = y > 1.2 ? 0.17 + (1.3 - y) * 0.1 : 0.18;
    return [x, y, 0.024 + rz * Math.sqrt(Math.max(0, 1 - (x / 0.283) ** 2))];
  };
  let x = -0.185;
  for (const letter of ["P", "R", "I", "M"]) {
    for (const [x0, y0, x1, y1] of LETTERS[letter]) {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const nx = (-(y1 - y0) / len) * 0.42;
      const ny = ((x1 - x0) / len) * 0.42;
      const parts = 2;
      for (let i = 0; i < parts; i++) {
        const p = (u: number, s: number) => {
          const gx = x0 + (x1 - x0) * u + nx * s;
          const gy = y0 + (y1 - y0) * u + ny * s;
          // Leaning forward a little, as painted.
          return front(x + (gx + gy * 0.14) * size, 1.165 + gy * size);
        };
        const u0 = i / parts;
        const u1 = (i + 1) / parts;
        clay.quad(p(u0, 1), p(u0, -1), p(u1, -1), p(u1, 1), "#b2bf00");
      }
    }
    x += (letter === "I" ? 3.2 : 5.1) * size;
  }
}

function belt(clay: Clay) {
  const ring = (y: number, r: number) =>
    arc(y, 0.27 * r, 0.175 * r, 0, 9, 369, 20);
  clay.loft(
    [ring(0.99, 0.99), ring(0.985, 1.03), ring(0.93, 1.03), ring(0.925, 0.99)],
    GOLD,
  );
  clay.tube(
    [
      [0, 0.957, 0.172],
      [0, 0.957, 0.2],
    ],
    0.045,
    GOLD,
    8,
  );
}

/** A strip of gold along a line of points, a little proud of the cloth. */
function trim(clay: Clay, line: readonly P[], wide: P, paint: Paint = GOLD) {
  for (let i = 0; i < line.length - 1; i++) {
    const [p, q] = [line[i], line[i + 1]];
    const over = (v: P): P => [v[0] + wide[0], v[1] + wide[1], v[2] + wide[2]];
    clay.quad(p, q, over(q), over(p), paint);
    clay.quad(over(p), over(q), q, p, paint);
  }
}

/** The mantle: off the shoulders, open before him over the jacket. */
function mantle(clay: Clay, seated: boolean) {
  const n = 40;
  // From his left breast round behind him to behind the right arm.
  const levels: [number, number, number, number, number, number, number][] = [
    // y, rx, rz, z, from, to, folds
    [1.5, 0.15, 0.14, -0.03, 38, 292, 0],
    [1.435, 0.235, 0.165, -0.025, 34, 288, 0.01],
    [1.375, 0.315, 0.205, -0.015, 30, 280, 0.015],
    [1.2, 0.36, 0.25, -0.01, 27, 265, 0.03],
    [0.97, 0.38, 0.27, -0.02, 25, 262, 0.045],
    ...(seated
      ? ([
          [0.9, 0.39, 0.27, -0.03, 32, 262, 0.05],
          [0.85, 0.385, 0.27, -0.03, 32, 262, 0.05],
        ] as [number, number, number, number, number, number, number][])
      : ([
          [0.6, 0.42, 0.34, -0.04, 24, 262, 0.06],
          [0.28, 0.46, 0.4, -0.06, 23, 262, 0.07],
          [0.03, 0.5, 0.46, -0.08, 22, 262, 0.075],
        ] as [number, number, number, number, number, number, number][])),
  ];
  const rings = levels.map(([y, rx, rz, z, from, to, fold]) =>
    arc(y, rx, rz, z, from, to, n, fold, 13),
  );
  clay.loft(rings, PURPLE, false);
  // Its inside, seen where it falls open.
  clay.loft(
    rings.map((r) => [...r].reverse()),
    ["#1a0522", "#2d0b3b"],
    false,
  );
  // Gold down both edges and along the hem, and stars worked into it.
  const edge = rings.map((r) => r[0]);
  const back = rings.map((r) => r[n - 1]);
  trim(
    clay,
    edge.map(([x, y, z]): P => [x - 0.004, y, z + 0.008]),
    [0.045, 0, -0.012],
  );
  trim(
    clay,
    back.map(([x, y, z]): P => [x - 0.008, y, z]),
    [-0.002, 0, -0.045],
  );
  const hem = rings[rings.length - 1];
  trim(
    clay,
    hem.map(([x, y, z]): P => [x * 1.012, y, z * 1.012]),
    [0, 0.055, 0],
  );
  for (let i = 3; i < rings.length - 1; i++) {
    for (let k = 3 + (i % 2) * 2; k < n - 2; k += 5) {
      const p = rings[i][k];
      const out = 1.03;
      const c: P = [p[0] * out, p[1] - 0.02, p[2] * out];
      const l = Math.hypot(p[0], p[2]) || 1;
      const u: P = [p[2] / l, 0, -p[0] / l];
      const s = 0.021;
      const pt = (a: number, b: number): P => [
        c[0] + u[0] * a * s,
        c[1] + b * s,
        c[2] + u[2] * a * s,
      ];
      clay.quad(pt(0, 1.4), pt(-1, 0), pt(0, -1.4), pt(1, 0), "#dba21f");
    }
  }
  // The brooch at his left breast.
  const [bx, by, bz] = rings[2][0];
  clay.tube(
    [
      [bx - 0.01, by, bz],
      [bx - 0.005, by, bz + 0.035],
    ],
    0.042,
    GOLD,
    8,
  );
  clay.tube(
    [
      [bx - 0.008, by, bz + 0.03],
      [bx - 0.004, by, bz + 0.045],
    ],
    0.02,
    ["#7a0000", "#ff2a36"],
    6,
  );
}

/** The long tunic under it, white with a purple stripe, and his boots. */
function tunic(clay: Clay, seated: boolean) {
  const n = 28;
  const stripe = (_: number, k: number) => {
    const t = (((k + 0.5) / n) * 360 + 6.5) % 360;
    return Math.min(t, 360 - t) < 14 ? PURPLE : WOOL;
  };
  const boot = (x: number, z: number) => {
    clay.box(x, 0, z, 0.1, 0.09, 0.27, ["#24082f", "#541a6a", "#702a89"]);
    clay.box(x, 0.075, z + 0.06, 0.106, 0.02, 0.05, GOLD);
  };
  if (!seated) {
    const ring = (y: number, rx: number, rz: number, fold: number) =>
      arc(y, rx, rz, 0, 6.5, 366.5, n, fold, 11);
    clay.loft(
      [
        ring(0.95, 0.255, 0.165, 0),
        ring(0.75, 0.275, 0.2, 0.03),
        ring(0.4, 0.29, 0.235, 0.05),
        ring(0.12, 0.305, 0.26, 0.06),
      ],
      stripe,
    );
    const low = ring(0.12, 0.31, 0.265, 0.06);
    trim(clay, [...low, low[0]], [0, 0.05, 0]);
    boot(-0.11, 0.2);
    boot(0.11, 0.2);
    return;
  }
  // Sitting: over the lap and down from the knees.
  const across = (
    y: number,
    z: number,
    rx: number,
    thick: number,
    tilt: number,
  ) =>
    Array.from({ length: n }, (_, k): P => {
      const t = angle(((k + 0.5) / n) * 360 + 6.5 - 360 / n / 2);
      const u = Math.cos(t) * thick * (1 + 0.1 * Math.cos(t * 9));
      return [rx * Math.sin(t), y + u * Math.cos(tilt), z + u * Math.sin(tilt)];
    });
  clay.loft(
    [
      across(0.98, 0.02, 0.255, 0.16, 1.5),
      across(0.9, 0.16, 0.275, 0.13, 0.6),
      across(0.88, 0.36, 0.28, 0.115, 0.1),
      across(0.86, 0.5, 0.275, 0.12, 0.6),
      across(0.74, 0.58, 0.27, 0.12, 1.45),
      across(0.52, 0.585, 0.285, 0.13, 1.57),
    ],
    stripe,
  );
  const low = across(0.52, 0.585, 0.29, 0.136, 1.57);
  trim(clay, [...low, low[0]], [0, 0.05, 0]);
  clay.at(new Matrix4().makeTranslation(0, SEATED, 0.55), () => {
    boot(-0.12, 0.12);
    boot(0.12, 0.12);
  });
}

/** Everything but the head and the right arm. */
export function bodyGeometry(seated: boolean) {
  const clay = new Clay();
  // Built at standing height; a seated man is let down onto his chair.
  clay.at(new Matrix4().makeTranslation(0, seated ? -SEATED : 0, 0), () => {
    jacket(clay);
    belt(clay);
    tunic(clay, seated);
    mantle(clay, seated);
    if (seated) {
      // His left hand on the arm of the throne.
      clay.tube(
        [
          [0.24, 1.3, 0.04],
          [0.36, 1.13, 0.1],
          [0.4, 1.08, 0.3],
        ],
        [0.09, 0.085, 0.05],
        JACKET,
        8,
      );
      clay.box(0.41, 1.04, 0.35, 0.09, 0.05, 0.12, HIDE);
    }
  });
  return clay.geometry();
}

/** The right arm, from the shoulder at the origin, the forearm held out. */
export function armGeometry() {
  const clay = new Clay();
  const elbow: P = [-0.085, -0.26, 0.05];
  const wrist: P = [-0.07, -0.23, 0.29];
  clay.tube(
    [[0.02, 0.02, 0], [-0.045, -0.06, 0.01], elbow],
    [0.07, 0.082, 0.062],
    (_, k) => (k === 3 || k === 4 ? LIME : JACKET),
    8,
  );
  clay.tube(
    [elbow, wrist],
    [0.063, 0.05],
    (_, k) => (k === 3 ? LIME : JACKET),
    8,
  );
  // A gold band, and the hand closed on the sceptre.
  clay.tube(
    [
      [-0.071, -0.232, 0.275],
      [-0.069, -0.229, 0.305],
    ],
    0.056,
    GOLD,
    8,
  );
  clay.box(-0.068, -0.27, 0.355, 0.085, 0.085, 0.1, HIDE);
  clay.box(-0.035, -0.255, 0.375, 0.05, 0.055, 0.05, HIDE);
  return clay.geometry();
}

/** The hand, from the shoulder: what is held is hung there. */
export const HAND: P = [-0.068, -0.23, 0.36];

/** An ivory staff with a gold eagle, wings half open. */
export function sceptreGeometry() {
  const clay = new Clay();
  clay.tube(
    [
      [0, -0.42, 0],
      [0, 0.3, 0],
    ],
    0.017,
    IVORY,
    7,
  );
  clay.tube(
    [
      [0, -0.44, 0],
      [0, -0.4, 0],
    ],
    0.027,
    GOLD,
    7,
  );
  clay.tube(
    [
      [0, 0.28, 0],
      [0, 0.33, 0],
    ],
    [0.022, 0.05],
    GOLD,
    8,
  );
  eagle(clay, 0, 0.34, 0, 0.085);
  return clay.geometry();
}

export function eagle(clay: Clay, x: number, y: number, z: number, s: number) {
  const p = (a: number, b: number, c: number): P => [
    x + a * s,
    y + b * s,
    z + c * s,
  ];
  clay.tube(
    [p(0, 0, -0.1), p(0, 0.6, 0), p(0, 1.15, 0.05)],
    [0.2 * s, 0.42 * s, 0.16 * s],
    GOLD,
    7,
  );
  clay.tube(
    [p(0, 1.15, 0.05), p(0, 1.45, 0.12), p(0, 1.4, 0.45)],
    [0.17 * s, 0.2 * s, 0.03 * s],
    GOLD,
    6,
  );
  for (const side of [-1, 1]) {
    const f = (a: number, b: number, c: number) => p(side * a, b, c);
    const wing: P[] = [
      f(0.3, 1.05, 0),
      f(1.1, 1.75, -0.15),
      f(1.75, 1.85, -0.25),
      f(1.55, 0.9, -0.2),
      f(1.05, 0.35, -0.12),
      f(0.3, 0.3, 0),
    ];
    for (let i = 1; i < wing.length - 1; i++) {
      clay.tri(wing[0], wing[i], wing[i + 1], i % 2 ? "#f7c945" : "#dba21f");
      clay.tri(wing[0], wing[i + 1], wing[i], i % 2 ? "#a8730f" : "#dba21f");
    }
  }
}

/** The white cloth whose fall starts the chariots (mappa). */
export function clothGeometry() {
  const clay = new Clay();
  const ring = (y: number, r: number, twist: number): P[] =>
    Array.from({ length: 10 }, (_, k) => {
      const t = (k / 10) * Math.PI * 2;
      const w = r * (k % 2 ? 1 : 0.55);
      return [w * Math.sin(t + twist), y, w * Math.cos(t + twist)];
    });
  clay.loft(
    [
      ring(0.06, 0.03, 0),
      ring(0, 0.045, 0.1),
      ring(-0.2, 0.12, 0.25),
      ring(-0.42, 0.19, 0.4),
    ],
    ["#b9b2a2", "#e2dccd", "#ffffff"],
  );
  return clay.geometry();
}

/** A throne of gold and purple, a laurel wreath behind his head. */
export function throneGeometry() {
  const clay = new Clay();
  clay.box(0, 0, 0.02, 0.98, 0.1, 0.92, GOLD);
  clay.box(0, 0.1, 0, 0.84, 0.33, 0.7, IVORY);
  clay.box(0, 0.43, 0.02, 0.8, 0.06, 0.7, PURPLE);
  for (const x of [-0.46, 0.46]) {
    clay.box(x, 0.1, -0.32, 0.1, 1.42, 0.1, GOLD);
    clay.box(x, 0.1, 0.33, 0.1, 0.52, 0.1, GOLD);
    clay.box(x, 0.6, 0.01, 0.11, 0.06, 0.76, GOLD);
    clay.tube(
      [
        [x, 1.52, -0.32],
        [x, 1.6, -0.32],
        [x, 1.68, -0.32],
      ],
      [0.035, 0.07, 0.03],
      GOLD,
      7,
    );
    clay.tube(
      [
        [x, 0.63, 0.36],
        [x, 0.63, 0.45],
      ],
      [0.05, 0.075],
      GOLD,
      8,
    );
  }
  clay.box(0, 0.45, -0.34, 0.82, 1.04, 0.07, PURPLE);
  clay.box(0, 1.46, -0.34, 0.86, 0.07, 0.1, GOLD);
  const wreath = 0.36;
  for (let i = 0; i < 30; i++) {
    const t = angle(-160 + (320 * i) / 29) + Math.PI / 2;
    for (const out of [-1, 1]) {
      const r = wreath + out * 0.028;
      const lean = i < 15 ? 0.34 : -0.34;
      const at = (a: number, q: number): P => [
        q * Math.cos(a),
        1.62 + q * Math.sin(a),
        -0.36,
      ];
      const [p, q, m] = [
        at(t, r - 0.02),
        at(t + lean, r + out * 0.045),
        at(t + lean * 0.3, r + out * 0.05),
      ];
      clay.tri(p, q, m, i % 2 ? "#f7c945" : "#dba21f");
      clay.tri(p, m, q, i % 2 ? "#dba21f" : "#a8730f");
    }
  }
  return clay.geometry();
}
