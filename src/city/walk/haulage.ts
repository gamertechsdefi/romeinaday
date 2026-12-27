/**
 * Carts and litters near the walker. From the sky they are plain shapes
 * drawn with the crowd (people/People.tsx); at street level those within
 * reach are left out of that draw and stand here instead: a wagon behind a
 * yoke of oxen, with a load to suit the hour, and a curtained litter on its
 * poles. All of a kind are one draw. Those who lead and bear them are people
 * like any others, put in their places by Townspeople.tsx.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { loft } from "../circus/horses";

/** Never more than this many of each at once. */
export const HAUL_MOST = 8;
/** What a cart may carry. */
export const LOADS = ["wine", "timber", "bricks", "stone", "sacks"] as const;
export type Load = (typeof LOADS)[number];

/** Where people stand, as [x, z] ahead of the middle, and what they do. */
export const LEADER = [-0.42, 4.35] as const;
export const BEARERS = [
  [0.47, 1.62],
  [-0.47, 1.62],
  [0.47, -1.62],
  [-0.47, -1.62],
] as const;
/** Who is carried: on the couch, at its back. */
export const PASSENGER = { z: -0.3, up: 0.29 };
/** The poles of a litter, across and up: on the shoulder of a grown man. */
const POLE = { x: 0.62, y: 1.5 };

/* --------------------------------------------------------------- shapes */

type P3 = [number, number, number];
const ink = new Color();

/** Paint a shape one colour, a little darker towards its foot. */
function paint(g: BufferGeometry, c: string, foot = 1) {
  ink.set(c);
  const { position } = g.attributes;
  g.computeBoundingBox();
  const lo = g.boundingBox?.min.y ?? 0;
  const hi = g.boundingBox?.max.y ?? 1;
  const out = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const k = foot + (1 - foot) * ((position.getY(i) - lo) / (hi - lo || 1));
    ink.toArray(out, i * 3);
    for (let q = 0; q < 3; q++) out[i * 3 + q] *= k;
  }
  g.setAttribute("color", new BufferAttribute(out, 3));
  g.deleteAttribute("uv");
  return g;
}

const box = (
  w: number,
  h: number,
  l: number,
  [x, y, z]: P3,
  c: string,
  foot = 0.85,
) => paint(new BoxGeometry(w, h, l).translate(x, y, z), c, foot);

const from = new Vector3();
const to = new Vector3();
const UP = new Vector3(0, 1, 0);
/** A round bar from one place to another. */
function bar(a: P3, b: P3, r: number, c: string, sides = 7, r2 = r) {
  from.set(...a);
  to.set(...b).sub(from);
  const g = new CylinderGeometry(r2, r, to.length(), sides, 1);
  g.translate(0, to.length() / 2, 0);
  g.applyQuaternion(
    new Quaternion().setFromUnitVectors(UP, to.clone().normalize()),
  );
  return paint(g.translate(...a), c);
}

/** A bent, tapering tube: [x, y, z, thickness] along it. */
function tube(points: [number, number, number, number][], c: string) {
  const SIDES = 7;
  const pos: number[] = [];
  const index: number[] = [];
  const along = new Vector3();
  const side = new Vector3();
  const up = new Vector3();
  points.forEach(([x, y, z, r], i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    side.set(0, 0, 1);
    if (Math.abs(along.z) > 0.8) side.set(1, 0, 0);
    up.crossVectors(along, side).normalize();
    side.crossVectors(up, along);
    for (let k = 0; k < SIDES; k++) {
      const s = Math.cos((k / SIDES) * Math.PI * 2) * r;
      const u = Math.sin((k / SIDES) * Math.PI * 2) * r;
      pos.push(
        x + side.x * s + up.x * u,
        y + side.y * s + up.y * u,
        z + side.z * s + up.z * u,
      );
      if (i === 0) continue;
      const q = i * SIDES + k;
      const n = i * SIDES + ((k + 1) % SIDES);
      index.push(q - SIDES, n - SIDES, q, n - SIDES, n, q);
    }
  });
  // Closed at both ends.
  for (const [ring, flip] of [
    [0, false],
    [points.length - 1, true],
  ] as const)
    for (let k = 1; k < SIDES - 1; k++) {
      const o = ring * SIDES;
      if (flip) index.push(o, o + k, o + k + 1);
      else index.push(o, o + k + 1, o + k);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return paint(g, c);
}

/** All one mesh, whether or not each came with an index. */
function join(parts: BufferGeometry[]) {
  const g = mergeGeometries(
    parts.map((p) => {
      p.deleteAttribute("uv");
      if (p.index) return p;
      const n = p.attributes.position.count;
      p.setIndex(Array.from({ length: n }, (_, i) => i));
      return p;
    }),
  );
  if (!g) throw new Error("haulage: could not merge geometry");
  return g;
}

/** A steady "random" number for the n-th of something, 0..1. */
const any = (n: number) => {
  const x = Math.sin(n * 91.7 + 13.1) * 43758.5453;
  return x - Math.floor(x);
};
const PLANKS = ["#7d5c3c", "#6e4f33", "#8a6845", "#75553a", "#644830"];
const plank = (n: number) => PLANKS[Math.floor(any(n) * PLANKS.length)];
const DARK = "#46321f";
const IRON = "#2f2b28";

/** The wagon itself, its pole and yoke. */
function wagon() {
  const parts: BufferGeometry[] = [];
  const z = -0.4;
  // The floor, plank by plank, on two beams and the axle.
  for (let i = 0; i < 6; i++)
    parts.push(
      box(0.205, 0.045, 2.7, [-0.53 + i * 0.212, 0.84, z], plank(i), 0.9),
    );
  for (const x of [-0.42, 0.42])
    parts.push(box(0.1, 0.12, 2.76, [x, 0.755, z], DARK));
  parts.push(bar([-0.86, 0.6, z], [0.86, 0.6, z], 0.055, DARK));
  for (const x of [-0.42, 0.42])
    parts.push(box(0.12, 0.16, 0.24, [x, 0.65, z], DARK));
  // Its sides: stakes, and boards with daylight between them.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++)
      parts.push(
        bar(
          [s * 0.63, 0.74, z - 1.28 + k * 0.64],
          [s * 0.69, 1.36, z - 1.28 + k * 0.64],
          0.03,
          DARK,
          5,
          0.022,
        ),
      );
    for (let k = 0; k < 3; k++)
      parts.push(
        box(
          0.03,
          0.13,
          2.72,
          [s * (0.622 + k * 0.018), 0.95 + k * 0.17, z],
          plank(k + (s > 0 ? 20 : 30)),
        ),
      );
  }
  for (const e of [-1, 1])
    for (let k = 0; k < 2; k++)
      parts.push(
        box(
          1.24,
          0.14,
          0.03,
          [0, 0.95 + k * 0.17, z + e * 1.35],
          plank(k + 40),
        ),
      );
  // The pole between the oxen, and the yoke over their necks, lashed on.
  parts.push(bar([0, 0.74, 0.8], [0, 1.24, 3.2], 0.05, DARK, 7, 0.038));
  parts.push(
    tube(
      [
        [-0.8, 1.38, 3.1, 0.03],
        [-0.62, 1.45, 3.1, 0.048],
        [-0.4, 1.46, 3.1, 0.052],
        [-0.16, 1.36, 3.1, 0.05],
        [0.16, 1.36, 3.1, 0.05],
        [0.4, 1.46, 3.1, 0.052],
        [0.62, 1.45, 3.1, 0.048],
        [0.8, 1.38, 3.1, 0.03],
      ],
      "#80603f",
    ),
    box(0.11, 0.2, 0.12, [0, 1.29, 3.1], "#9b835c"),
  );
  // Straps round each neck.
  for (const x of [-0.4, 0.4])
    parts.push(
      tube(
        [
          [x - 0.17, 1.42, 3.1, 0.014],
          [x - 0.19, 1.1, 3.1, 0.014],
          [x - 0.09, 0.84, 3.1, 0.014],
          [x + 0.09, 0.84, 3.1, 0.014],
          [x + 0.19, 1.1, 3.1, 0.014],
          [x + 0.17, 1.42, 3.1, 0.014],
        ],
        "#3b2618",
      ),
    );
  return join(parts);
}

/** The goad on its leader's shoulder. */
function goad() {
  const [gx, gz] = LEADER;
  return bar(
    [gx - 0.17, 1.4, gz + 0.28],
    [gx - 0.2, 1.88, gz - 1.0],
    0.014,
    "#94734a",
    5,
    0.008,
  );
}

/** A jar for wine: foot, belly, neck, and two handles. */
function amphora(x: number, z: number, n: number) {
  const tall = 0.92 + any(n) * 0.12;
  const c = ["#b06f47", "#a5633f", "#bd8257", "#c39670"][
    Math.floor(any(n + 7) * 4)
  ];
  const jar = new LatheGeometry(
    [
      [0.02, 0],
      [0.07, 0.12],
      [0.135, 0.34],
      [0.135, 0.46],
      [0.05, 0.6],
      [0.045, 0.72],
      [0.062, 0.75],
      [0.03, 0.75],
    ].map(([r, y]) => new Vector2(r, y * tall)),
    9,
  );
  const lean = (any(n + 3) - 0.5) * 0.14;
  const g = join([
    paint(jar, c, 0.55),
    paint(
      new CylinderGeometry(0.036, 0.036, 0.03, 7).translate(0, 0.75 * tall, 0),
      "#e2d3ae",
    ),
    ...[-1, 1].map((s) =>
      tube(
        [
          [s * 0.045, 0.71 * tall, 0, 0.012],
          [s * 0.105, 0.68 * tall, 0, 0.012],
          [s * 0.105, 0.54 * tall, 0, 0.012],
        ],
        c,
      ),
    ),
  ]);
  return g
    .rotateY(any(n + 5) * 6)
    .rotateX(lean)
    .translate(x, 0.85, z);
}

function loadOf(load: Load) {
  const parts: BufferGeometry[] = [];
  const z = -0.4;
  if (load === "wine") {
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 8; k++)
        parts.push(amphora(-0.43 + i * 0.287, z - 1.12 + k * 0.32, i * 8 + k));
    // Packed in straw.
    parts.push(box(1.2, 0.2, 2.62, [0, 0.96, z], "#b79a58", 0.7));
  } else if (load === "timber") {
    let n = 0;
    [5, 4, 3].forEach((count, row) => {
      for (let i = 0; i < count; i++) {
        const r = 0.1 + any(n) * 0.018;
        const x = (i - (count - 1) / 2) * 0.235;
        const y = 0.97 + row * 0.195;
        const l = 1.5 + any(n + 9) * 0.25;
        const off = z + (any(n + 4) - 0.5) * 0.2;
        parts.push(
          bar([x, y, off - l], [x, y, off + l * 0.86], r, "#6d5036", 9),
        );
        // Fresh cut at the ends.
        parts.push(
          bar(
            [x, y, off - l - 0.004],
            [x, y, off + l * 0.86 + 0.004],
            r * 0.84,
            "#c49b66",
            9,
          ),
        );
        n++;
      }
    });
  } else if (load === "bricks") {
    let n = 0;
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 6; k++) {
        const high = 7 + Math.floor(any(n + 50) * 3);
        for (let q = 0; q < high; q++) {
          const c = ["#a4553a", "#b0644a", "#97492f", "#bb7452"][
            Math.floor(any(n * 11 + q) * 4)
          ];
          parts.push(
            box(
              0.35,
              0.05,
              0.37,
              [
                -0.38 + i * 0.38 + (any(n + q * 3) - 0.5) * 0.02,
                0.892 + q * 0.057,
                z - 1.05 + k * 0.42 + (any(n * 5 + q) - 0.5) * 0.03,
              ],
              c,
              0.8,
            ),
          );
        }
        n++;
      }
  } else if (load === "stone") {
    parts.push(
      box(1.02, 0.52, 1.16, [0, 1.14, z - 0.64], "#b3a88f", 0.84),
      box(0.92, 0.46, 1.02, [0.02, 1.11, z + 0.62], "#a59a80", 0.84),
      box(0.62, 0.32, 0.7, [-0.06, 1.56, z - 0.6], "#bbb098", 0.86),
    );
    // On rollers, and roped down.
    for (let k = 0; k < 5; k++)
      parts.push(
        bar(
          [-0.55, 0.88, z - 1.1 + k * 0.52],
          [0.55, 0.88, z - 1.1 + k * 0.52],
          0.035,
          "#7a5b3b",
        ),
      );
    for (const at of [z - 1.05, z - 0.18])
      parts.push(
        tube(
          [
            [-0.66, 1.2, at, 0.014],
            [-0.52, 1.41, at, 0.014],
            [0.52, 1.41, at, 0.014],
            [0.66, 1.2, at, 0.014],
          ],
          "#a58a58",
        ),
      );
  } else {
    // Empty sacks and a few full ones, going home.
    for (let k = 0; k < 7; k++) {
      const g = loft(
        [
          [0, -0.36, 0.05, 0.04],
          [0, -0.3, 0.18, 0.11],
          [0, 0, 0.23, 0.15],
          [0, 0.28, 0.18, 0.11],
          [0, 0.35, 0.05, 0.05],
        ],
        1,
        0,
        9,
      );
      const row = k < 5 ? 0 : 1;
      g.rotateY(any(k) * 0.8 - 0.4 + (k % 2 ? 1.57 : 0));
      g.translate(
        (k % 2 ? 0.27 : -0.27) * (row ? 0.4 : 1),
        1.0 + row * 0.24,
        z - 0.95 + (row ? k - 4.4 : k) * 0.44,
      );
      parts.push(paint(g, ["#b9a478", "#a99467", "#c4b189"][k % 3], 0.65));
    }
  }
  return join(parts);
}

/** A solid wheel of three boards, battened together and shod with iron. */
function wheel() {
  const across = (g: BufferGeometry) => g.rotateZ(Math.PI / 2);
  const parts = [
    paint(across(new CylinderGeometry(0.6, 0.6, 0.075, 26, 1, true)), IRON),
    paint(across(new CylinderGeometry(0.58, 0.58, 0.05, 20)), "#2c1f14"),
    paint(across(new CylinderGeometry(0.105, 0.125, 0.24, 10)), "#4a3522"),
    paint(across(new CylinderGeometry(0.05, 0.05, 0.27, 8)), IRON),
  ];
  // The faces: boards cut to the round.
  for (const s of [-1, 1]) {
    const cuts = [-0.6, -0.2, 0.2, 0.6];
    for (let b = 0; b < 3; b++) {
      const pos: number[] = [];
      const index: number[] = [];
      const normal: number[] = [];
      const lo = cuts[b] + 0.004;
      const hi = cuts[b + 1] - 0.004;
      const N = 8;
      for (let i = 0; i <= N; i++) {
        const z = lo + ((hi - lo) * i) / N;
        const y = Math.sqrt(Math.max(0, 0.585 ** 2 - z * z));
        pos.push(s * 0.036, y, z, s * 0.036, -y, z);
        normal.push(s, 0, 0, s, 0, 0);
        if (i === 0) continue;
        const q = i * 2;
        if (s > 0) index.push(q - 2, q, q - 1, q - 1, q, q + 1);
        else index.push(q - 2, q - 1, q, q - 1, q + 1, q);
      }
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute(
        "normal",
        new BufferAttribute(new Float32Array(normal), 3),
      );
      g.setIndex(index);
      parts.push(paint(g, PLANKS[b + 1]));
    }
    for (const y of [-0.3, 0.3])
      parts.push(box(0.03, 0.08, 0.94, [s * 0.05, y, 0], DARK));
  }
  return join(parts);
}

/** An ox's joints: where its legs hang from, and the knee below. */
const OX = { y: 0.82, fore: 0.44, hind: -0.66, x: 0.17, knee: 0.39 };
const HORN = "#e8dcc0";

/** One colour for a part whatever the coat: the coat is taken out of it. */
function oxBody() {
  const parts = [
    loft(
      [
        [1.06, -0.95, 0.04, 0.07],
        [1.06, -0.9, 0.18, 0.2],
        [1.05, -0.7, 0.28, 0.32],
        [1.0, -0.35, 0.31, 0.37],
        [0.98, 0.05, 0.325, 0.39],
        [1.02, 0.38, 0.28, 0.4],
        [1.07, 0.6, 0.2, 0.33],
        [1.09, 0.74, 0.05, 0.12],
      ],
      1,
      0,
      16,
    ),
    // The neck, held level under the yoke, and the fold of skin below it.
    loft(
      [
        [1.1, 0.3, 0.14, 0.26, 0.2],
        [1.14, 0.5, 0.165, 0.29, 0.2],
        [1.16, 0.74, 0.13, 0.24, 0.2],
        [1.19, 0.98, 0.105, 0.18, 0.1],
        [1.2, 1.1, 0.04, 0.07],
      ],
      1,
      0,
      12,
    ),
    loft(
      [
        [0.78, 0.36, 0.01, 0.05],
        [0.76, 0.52, 0.028, 0.15],
        [0.84, 0.78, 0.024, 0.14],
        [0.99, 0.98, 0.01, 0.05],
      ],
      0.86,
      0,
      6,
    ),
    // The head: broad at the brow, down to a dark wet muzzle.
    loft(
      [
        [1.33, 0.97, 0.05, 0.05, -0.75],
        [1.28, 1.03, 0.115, 0.12, -0.75],
        [1.17, 1.15, 0.112, 0.125, -0.8],
        [1.04, 1.28, 0.08, 0.1, -0.8],
        [0.96, 1.36, 0.068, 0.08, -0.8],
      ],
      0.96,
      0,
      12,
    ),
    loft(
      [
        [0.98, 1.34, 0.072, 0.083, -0.8],
        [0.92, 1.4, 0.08, 0.08, -0.8],
        [0.885, 1.435, 0.055, 0.055, -0.8],
        [0.875, 1.445, 0.004, 0.004, -0.8],
      ],
      0.2,
      0,
      10,
    ),
    // Tail, with its tuft.
    tube(
      [
        [0, 1.27, -0.88, 0.035],
        [0, 1.2, -0.99, 0.028],
        [0, 0.75, -1.02, 0.017],
      ],
      "#d8d8d8",
    ),
    tube(
      [
        [0, 0.77, -1.02, 0.018],
        [0, 0.64, -1.025, 0.045],
        [0, 0.48, -1.02, 0.006],
      ],
      "#4a4a4a",
    ),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      tube(
        [
          [s * 0.07, 1.33, 1.0, 0.034],
          [s * 0.19, 1.36, 1.0, 0.03],
          [s * 0.29, 1.43, 1.05, 0.022],
          [s * 0.33, 1.54, 1.12, 0.014],
          [s * 0.32, 1.63, 1.14, 0.003],
        ],
        HORN,
      ),
    );
    parts.push(
      tube(
        [
          [s * 0.09, 1.25, 0.99, 0.02],
          [s * 0.17, 1.24, 0.96, 0.04],
          [s * 0.27, 1.2, 0.94, 0.004],
        ],
        "#b5b0aa",
      ),
    );
    // Eyes.
    parts.push(
      paint(
        new SphereGeometry(0.021, 8, 6).translate(s * 0.098, 1.225, 1.125),
        "#0c0a08",
      ),
    );
  }
  const g = join(parts);
  // Smoky at the shoulders, neck and brow, and pale beneath.
  const { position, color } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const z = position.getZ(i);
    const fore = Math.exp(-(((z - 0.6) / 0.42) ** 2)) * 0.2;
    const under = Math.max(0, 0.82 - y) * 0.6;
    const k = 1 - fore + under;
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
  return g;
}
const Q = Math.PI / 2;
const oxUpper = () =>
  loft(
    [
      [0.14, 0, 0.1, 0.15, Q],
      [0, 0, 0.105, 0.155, Q],
      [-0.18, 0, 0.078, 0.105, Q],
      [-OX.knee - 0.03, 0, 0.052, 0.058, Q],
    ],
    0.95,
    0,
    9,
  );
const oxLower = () =>
  join([
    loft(
      [
        [0.03, 0, 0.052, 0.058, Q],
        [-0.12, 0, 0.037, 0.043, Q],
        [-0.3, 0, 0.04, 0.046, Q],
        [-0.35, 0.01, 0.05, 0.058, Q],
      ],
      0.82,
      0,
      8,
    ),
    loft(
      [
        [-0.34, 0.01, 0.052, 0.062, Q],
        [-0.425, 0.025, 0.066, 0.085, Q],
        [-0.43, 0.025, 0.004, 0.004, Q],
      ],
      0.14,
      0,
      8,
    ),
  ]);
/** White, grey, dun and red: the breeds the farming books describe. */
const COATS = ["#d9d0bf", "#a89f92", "#a5764a", "#7c4a2d", "#c3ab88"];

/** Half the litter's length and breadth, and its floor and eaves. */
const CABIN = { x: 0.5, z: 0.98, floor: 1.02, top: 2.02 };

/** Frame, poles, couch and roof. */
function litterFrame() {
  const { x: X, z: Z, floor, top } = CABIN;
  const wood = "#5a3b22";
  const gilt = "#b98f3e";
  const parts: BufferGeometry[] = [
    box(X * 2, 0.07, Z * 2, [0, floor, 0], wood),
    // Under it: seen from below on a hill.
    box(X * 1.6, 0.04, Z * 1.7, [0, floor - 0.05, 0], "#3a2717"),
    box(X * 1.9, 0.13, Z * 1.9, [0, floor + 0.1, 0], "#33201a"),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      bar(
        [s * POLE.x, POLE.y, -2.25],
        [s * POLE.x, POLE.y, 2.25],
        0.036,
        "#6d4b2c",
        8,
      ),
    );
    for (const e of [-1, 1]) {
      // Bronze caps on the poles, posts with a finial.
      parts.push(
        bar(
          [s * POLE.x, POLE.y, e * 2.2],
          [s * POLE.x, POLE.y, e * 2.31],
          0.045,
          gilt,
          8,
          0.03,
        ),
      );
      parts.push(bar([s * X, floor, e * Z], [s * X, top, e * Z], 0.028, wood));
      parts.push(
        paint(
          new LatheGeometry(
            [
              [0.036, 0],
              [0.02, 0.03],
              [0.04, 0.065],
              [0.028, 0.1],
              [0, 0.13],
            ].map(([r, y]) => new Vector2(r, y)),
            8,
          ).translate(s * (X + 0.05), top + 0.04, e * (Z + 0.05)),
          gilt,
        ),
      );
      // It hangs from the poles by straps and an iron.
      parts.push(
        bar(
          [s * X, POLE.y, e * Z * 0.72],
          [s * (POLE.x + 0.03), POLE.y, e * Z * 0.72],
          0.026,
          IRON,
          6,
        ),
      );
    }
  }
  // Cushions at the back, and a coverlet over their feet.
  const soft = (rings: Parameters<typeof loft>[0], c: string) =>
    paint(loft(rings, 1, 0, 12), c, 0.6);
  parts.push(
    soft(
      [
        [floor + 0.29, -0.93, 0.05, 0.05],
        [floor + 0.29, -0.9, 0.4, 0.14],
        [floor + 0.29, -0.79, 0.43, 0.15],
        [floor + 0.27, -0.68, 0.3, 0.07],
      ],
      "#8a3f3a",
    ),
    soft(
      [
        [floor + 0.2, 0.02, 0.1, 0.04],
        [floor + 0.25, 0.1, 0.38, 0.21],
        [floor + 0.25, 0.4, 0.39, 0.2],
        [floor + 0.22, 0.75, 0.36, 0.14],
        [floor + 0.18, 0.9, 0.2, 0.05],
      ],
      "#c9b184",
    ),
    box(X * 1.88, 0.02, 0.05, [0, floor + 0.17, 0.93], gilt),
  );
  // The roof: a low vault of leather on a cornice.
  parts.push(
    box(X * 2 + 0.2, 0.05, Z * 2 + 0.2, [0, top + 0.015, 0], wood),
    box(X * 2 + 0.22, 0.018, Z * 2 + 0.22, [0, top + 0.03, 0], gilt),
  );
  const pos: number[] = [];
  const index: number[] = [];
  const A = 8;
  const B = 10;
  for (let i = 0; i <= B; i++)
    for (let k = 0; k <= A; k++) {
      const u = (k / A) * 2 - 1;
      const v = (i / B) * 2 - 1;
      const rise = 0.2 * (1 - u * u) ** 0.7 * (1 - v ** 6);
      pos.push(u * (X + 0.09), top + 0.04 + rise, v * (Z + 0.09));
      if (i === 0 || k === 0) continue;
      const q = i * (A + 1) + k;
      const p = q - A - 1;
      index.push(p - 1, q - 1, p, p, q - 1, q);
    }
  const roof = new BufferGeometry();
  roof.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  roof.setIndex(index);
  roof.computeVertexNormals();
  parts.push(paint(roof, "#54301f"));
  return join(parts);
}

/** Its curtains, closed at the ends and drawn back along the sides, in folds; in white, for the dye. */
function curtains() {
  const { x: X, z: Z, floor, top } = CABIN;
  const parts: BufferGeometry[] = [];
  const sheet = (
    a: [number, number],
    b: [number, number],
    out: [number, number],
    seed: number,
    /** Drawn back: gathered in, and tied at the middle. */
    tied = 0,
  ) => {
    const pos: number[] = [];
    const shade: number[] = [];
    const index: number[] = [];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const N = Math.round(long * (tied ? 60 : 34));
    const rows = tied ? [0, 0.1, 0.3, 0.52, 0.6, 1] : [0, 0.12, 0.55, 1];
    const R = rows.length;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const fold =
        Math.sin(t * long * 46 + seed) * 0.7 +
        Math.sin(t * long * 27 + seed * 2.1) * 0.3;
      rows.forEach((d, r) => {
        const deep = (0.008 + 0.021 * d + tied * 0.02) * fold + 0.02 + 0.02 * d;
        // Narrow at the tie, and spread again below it.
        const waist = Math.exp(-(((d - 0.56) / 0.2) ** 2));
        const u = t * (1 - tied * (0.25 + 0.5 * waist));
        pos.push(
          a[0] + (b[0] - a[0]) * u + out[0] * deep,
          top - (top - floor + 0.06) * d + (r === R - 1 ? 0.012 * fold : 0),
          a[1] + (b[1] - a[1]) * u + out[1] * deep,
        );
        // Darker in the folds, and a woven border at the hem.
        const k = (0.8 + 0.2 * fold) * (r === 0 ? 0.7 : 1);
        shade.push(k, k, k);
        if (i === 0 || r === 0) return;
        const q = i * R + r;
        const p = q - R;
        index.push(p - 1, p, q - 1, q - 1, p, q);
      });
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(shade), 3));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push(g);
  };
  for (const s of [-1, 1]) {
    sheet([s * X, -Z], [s * X, -Z + 0.5], [s, 0], s + 2, 1);
    sheet([s * X, Z], [s * X, Z - 0.5], [s, 0], s + 5, 1);
    sheet([X * s, Z * s], [-X * s, Z * s], [0, s], s + 8);
  }
  return join(parts);
}

/* --------------------------------------------------------------- drawing */

const at = new Vector3();
const spin = new Quaternion();
const turn = new Euler();
const one = new Vector3(1, 1, 1);
const frame = new Matrix4();
const local = new Matrix4();
const beast = new Matrix4();
const limb = new Matrix4();
const set = (m: Matrix4, x: number, y: number, z: number, pitch: number) =>
  m.compose(at.set(x, y, z), spin.setFromEuler(turn.set(pitch, 0, 0)), one);

/** An ox walks: each foot in its turn, near hind first. */
const FALL = [0, 0.5, 0.25, 0.75];
/** Metres to a full stride. */
const STRIDE = 1.45;

/** Where one stands: `pitch` is up the slope, `gone` how far it has come. */
export type Haul = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Up to its left, where the road slopes across. */
  bank: number;
  gone: number;
  /** 0 standing still to 1 on the move. */
  go: number;
  seed: number;
};

export function makeHaulage() {
  const wood = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
  });
  const hide = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const wool = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    side: DoubleSide,
  });
  const root = new Group();
  root.name = "haulage";
  const many = (g: BufferGeometry, m: MeshStandardMaterial, n: number) => {
    const mesh = new InstancedMesh(g, m, n);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    mesh.count = 0;
    root.add(mesh);
    return mesh;
  };
  const wagons = many(wagon(), wood, HAUL_MOST);
  const goads = many(goad(), wood, HAUL_MOST);
  const wheels = many(wheel(), wood, HAUL_MOST * 2);
  const loads = LOADS.map((l) => many(loadOf(l), wood, HAUL_MOST));
  const bodies = many(oxBody(), hide, HAUL_MOST * 2);
  const uppers = many(oxUpper(), hide, HAUL_MOST * 8);
  const lowers = many(oxLower(), hide, HAUL_MOST * 8);
  const litters = many(litterFrame(), wood, HAUL_MOST);
  const cloths = many(curtains(), wool, HAUL_MOST);
  const all = root.children as InstancedMesh[];
  const coats = COATS.map((c) => new Color(c));
  const put = (mesh: InstancedMesh, m: Matrix4) =>
    mesh.setMatrixAt(mesh.count++, m);
  const place = (h: Haul, roll: number, up: number) =>
    frame.compose(
      at.set(h.x, h.y + up, h.z),
      spin.setFromEuler(turn.set(-h.pitch, h.yaw, roll, "YXZ")),
      one,
    );

  return {
    root,
    begin() {
      for (const m of all) m.count = 0;
    },
    /** `led`: its carter is with it. */
    cart(h: Haul, load: Load, led: boolean) {
      // A little jolt over the stones.
      const jolt = h.go * 0.006 * Math.sin(h.gone * 7.3);
      place(h, h.bank + jolt, 0);
      put(wagons, frame);
      if (led) put(goads, frame);
      put(loads[LOADS.indexOf(load)], frame);
      for (const s of [-1, 1])
        put(
          wheels,
          limb.multiplyMatrices(
            frame,
            set(local, s * 0.77, 0.6, -0.4, h.gone / 0.6 + s),
          ),
        );
      for (const s of [-1, 1]) {
        // Two of a farm, though not always of a colour.
        const coat =
          coats[
            Math.floor(any(h.seed * 57 + (any(h.seed) < 0.3 ? s : 0)) * 5) % 5
          ];
        const step = h.gone / STRIDE + (s > 0 ? 0.31 : 0);
        const w = step * Math.PI * 2;
        beast.multiplyMatrices(
          frame,
          set(
            local,
            s * 0.4,
            h.go * 0.012 * Math.sin(w * 2),
            2.45,
            h.go * 0.012 * Math.sin(w * 2 + 1),
          ),
        );
        bodies.setColorAt(bodies.count, coat);
        put(bodies, beast);
        for (let l = 0; l < 4; l++) {
          const a = w + FALL[l] * Math.PI * 2;
          const hind = l < 2;
          limb.multiplyMatrices(
            beast,
            set(
              local,
              l % 2 ? OX.x : -OX.x,
              OX.y,
              hind ? OX.hind : OX.fore,
              h.go * 0.4 * Math.sin(a),
            ),
          );
          uppers.setColorAt(uppers.count, coat);
          put(uppers, limb);
          limb.multiply(
            set(local, 0, -OX.knee, 0, h.go * 0.62 * Math.max(0, -Math.cos(a))),
          );
          lowers.setColorAt(lowers.count, coat);
          put(lowers, limb);
        }
      }
    },
    /** `step` counts its bearers' strides, all in time. */
    litter(h: Haul, dye: Color, step: number) {
      const w = step * Math.PI * 2;
      place(
        h,
        h.go * 0.011 * Math.sin(w),
        h.go * 0.01 * Math.cos(w * 2) - 0.005,
      );
      cloths.setColorAt(cloths.count, dye);
      put(litters, frame);
      put(cloths, frame);
    },
    end() {
      for (const m of all) {
        m.visible = m.count > 0;
        if (!m.visible) continue;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    },
    dispose() {
      for (const m of all) {
        m.geometry.dispose();
        m.dispose();
      }
      for (const m of [wood, hide, wool]) m.dispose();
    },
  };
}
