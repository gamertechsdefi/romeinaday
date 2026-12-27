/**
 * The markets' stalls and shops, each trade's own: made once in code as a
 * single shape with its colours in it, so that a whole market costs the
 * screen no more than a handful of props. In the frame of the place a
 * customer stands at: +z is the street, the counter before them at -z, the
 * keeper behind it, and, for a shop, the wall of the house at WALL.
 */
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { PropBox } from "../walk/blocks";
import type { TradeId } from "./wares";

/** The counter: its middle, its top, and the wall behind a shop. */
const COUNTER = { z: -1, d: 0.58, w: 2.5, h: 0.92 };
const WALL = -2.18;
const HALF = 1.36;

const WOOD = "#6f4e31";
const PALE = "#a07b50";
const CLAY = "#b5764a";
const RED = "#a8452f";
const IRON = "#4b4a4c";
const BRONZE = "#a5813c";
const WICKER = "#a37a45";
const LINEN = "#e6dcc3";

/** Each trade's awning: its two colours. */
const AWNINGS: Record<TradeId, [string, string]> = {
  grocer: ["#5f7442", LINEN],
  butcher: ["#97392c", LINEN],
  merchant: ["#7d2f3f", "#d9b765"],
  spicer: ["#c08a2e", "#8e3f2a"],
  potter: ["#b0633d", LINEN],
  draper: ["#3f5f7d", "#d9c49a"],
  glazier: ["#3d7a7a", LINEN],
  smith: ["#5a5148", "#8d7d68"],
  cook: ["#a8452f", "#e2c06a"],
  barber: ["#6d7f8f", LINEN],
  banker: ["#4d6a4a", "#d9b765"],
};

const lathe = (points: [number, number][], n = 10) =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    n,
  );
/** Shapes a metre across and high, or as they are, standing on y = 0. */
const make = () => ({
  box: new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  drum: new CylinderGeometry(0.5, 0.5, 1, 10).translate(0, 0.5, 0),
  tub: new CylinderGeometry(0.5, 0.4, 1, 10).translate(0, 0.5, 0),
  heap: new ConeGeometry(0.5, 1, 9).translate(0, 0.5, 0),
  ball: new IcosahedronGeometry(0.5, 1),
  jar: lathe([
    [0, 0],
    [0.05, 0.02],
    [0.17, 0.32],
    [0.18, 0.5],
    [0.07, 0.66],
    [0.055, 0.82],
    [0.085, 0.86],
  ]),
  jug: lathe([
    [0, 0],
    [0.07, 0],
    [0.11, 0.1],
    [0.09, 0.19],
    [0.04, 0.25],
    [0.055, 0.31],
  ]),
  bowl: lathe([
    [0, 0.01],
    [0.05, 0],
    [0.07, 0.02],
    [0.15, 0.08],
    [0.14, 0.085],
    [0.05, 0.035],
    [0, 0.03],
  ]),
  flask: lathe(
    [
      [0, 0],
      [0.05, 0],
      [0.065, 0.05],
      [0.055, 0.1],
      [0.018, 0.13],
      [0.018, 0.21],
      [0.032, 0.22],
    ],
    8,
  ),
});
type Shapes = ReturnType<typeof make>;
let shapes: Shapes | null = null;

type Turn = { x?: number; y?: number; z?: number };

function workbench() {
  shapes ??= make();
  const kit = shapes;
  const parts: BufferGeometry[] = [];
  const ink = new Color();
  const put = (
    shape: keyof Shapes,
    color: string,
    at: [number, number, number],
    size: number | [number, number, number] = 1,
    turn: Turn = {},
  ) => {
    const g = kit[shape].index ? kit[shape].toNonIndexed() : kit[shape].clone();
    g.deleteAttribute("uv");
    const [w, h, d] = typeof size === "number" ? [size, size, size] : size;
    g.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(
          new Euler(turn.x ?? 0, turn.y ?? 0, turn.z ?? 0),
        ),
        new Vector3(w, h, d),
      ),
    );
    ink.set(color);
    const n = g.attributes.position.count;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) ink.toArray(c, i * 3);
    g.setAttribute("color", new BufferAttribute(c, 3));
    parts.push(g);
  };
  return {
    put,
    done() {
      const all = mergeGeometries(parts);
      for (const p of parts) p.dispose();
      return all;
    },
  };
}
type Put = ReturnType<typeof workbench>["put"];

/** A cloth on poles, in stripes, lower towards the street. */
function awning(put: Put, trade: TradeId, open: boolean) {
  const [a, b] = AWNINGS[trade];
  const front = -0.42;
  const back = open ? -2.12 : WALL;
  const [low, high] = [2.25, 2.62];
  const deep = Math.hypot(front - back, high - low);
  const tilt = Math.atan2(high - low, front - back);
  const n = 7;
  const w = (HALF * 2 + 0.24) / n;
  for (let i = 0; i < n; i++) {
    const x = -HALF - 0.12 + w * (i + 0.5);
    const c = i % 2 ? b : a;
    put("box", c, [x, (low + high) / 2, (front + back) / 2], [w, 0.035, deep], {
      x: tilt,
    });
    // Its edge, hanging, cut in tongues.
    put("box", c, [x, low - 0.2, front], [w * 0.86, 0.2, 0.025]);
  }
  for (const x of [-HALF, HALF]) {
    put("box", WOOD, [x, 0, front - 0.06], [0.075, low, 0.075]);
    if (open) put("box", WOOD, [x, 0, back], [0.075, high, 0.075]);
  }
  put("box", WOOD, [0, low - 0.06, front - 0.06], [HALF * 2, 0.06, 0.06]);
}

/** Boards on trestles in the open; masonry, painted, before a house. */
function counter(put: Put, open: boolean, cloth?: string) {
  const { z, d, w, h } = COUNTER;
  if (open) {
    put("box", PALE, [0, h - 0.06, z], [w, 0.06, d]);
    for (const x of [-w / 2 + 0.25, w / 2 - 0.25])
      for (const s of [-1, 1])
        put("box", WOOD, [x, 0, z + s * 0.12], [0.07, h - 0.05, 0.07], {
          x: s * 0.12,
        });
    // A cloth down the front of it.
    put(
      "box",
      cloth ?? "#cbb78f",
      [0, 0.28, z + d / 2 + 0.01],
      [w - 0.1, h - 0.3, 0.02],
    );
  } else {
    put("box", "#d9c8a6", [0, 0, z], [w, h - 0.05, d]);
    put("box", RED, [0, 0, z + d / 2 + 0.005], [w - 0.02, 0.5, 0.012]);
    put("box", "#e8e0cf", [0, h - 0.05, z], [w + 0.1, 0.05, d + 0.08]);
    // Shelves on the wall, behind whoever serves.
    for (const y of [1.15, 1.65])
      put("box", WOOD, [0, y, WALL + 0.12], [w, 0.04, 0.22]);
  }
}

/** Little things in a row or a heap, the same on every visit. */
const spread = (i: number, k: number) => {
  const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};
function basket(
  put: Put,
  x: number,
  z: number,
  y: number,
  colors: string[],
  size = 0.09,
) {
  put("tub", WICKER, [x, y, z], [0.44, 0.17, 0.4]);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const r = 0.15 * Math.sqrt(i / 13);
    put(
      "ball",
      colors[i % colors.length],
      [
        x + Math.cos(a) * r,
        y + 0.2 + (0.15 - r) * 0.55 + spread(i, x) * 0.02,
        z + Math.sin(a) * r,
      ],
      size,
    );
  }
}

const { z: Z, h: TOP } = COUNTER;
const SHELF = [1.19, 1.69];
const BACK = WALL + 0.13;

/** What lies on each counter, hangs over it and stands about it. */
const GOODS: Record<TradeId, (put: Put, open: boolean) => void> = {
  grocer(put, open) {
    basket(put, -0.95, Z, TOP, ["#5b3350", "#6d3f55"]);
    basket(put, -0.42, Z + 0.03, TOP, ["#a63a2a", "#c25a35", "#b8862f"]);
    basket(put, 0.12, Z - 0.02, TOP, ["#6f8a3c", "#56733a"], 0.13);
    basket(put, 0.66, Z + 0.02, TOP, ["#c9952f", "#d8ad4a"]);
    for (let i = 0; i < 3; i++)
      put("jug", "#c99a4b", [1.02 + (i % 2) * 0.12, TOP, Z - 0.15 + i * 0.15]);
    // Cabbages and leeks in crates, to the side.
    for (const [x, z] of open
      ? [
          [-1.05, -1.75],
          [1.05, -1.8],
        ]
      : [[1.1, -1.75]]) {
      put("box", PALE, [x, 0, z], [0.5, 0.32, 0.42]);
      for (let i = 0; i < 5; i++)
        put(
          "ball",
          i % 2 ? "#7d9a55" : "#94ab6a",
          [x - 0.14 + (i % 3) * 0.14, 0.36, z - 0.08 + (i % 2) * 0.17],
          0.19,
        );
    }
    if (!open)
      for (let i = 0; i < 6; i++)
        put("jug", CLAY, [-0.95 + i * 0.38, SHELF[i % 2], BACK]);
  },
  butcher(put, open) {
    // Sausages and hams from a rail, cheeses on the board.
    put("box", WOOD, [0, 1.98, -1.18], [HALF * 2, 0.05, 0.05]);
    for (let i = 0; i < 8; i++) {
      const x = -1.05 + i * 0.3;
      if (i % 3 === 1) {
        put("ball", "#a0533f", [x, 1.68, -1.18], [0.2, 0.4, 0.16]);
        put("drum", "#e6dcc3", [x, 1.84, -1.18], [0.035, 0.14, 0.035]);
      } else
        for (let k = 0; k < 3; k++)
          put(
            "ball",
            k % 2 ? "#7a2f24" : "#8c3a2b",
            [x, 1.88 - k * 0.15, -1.18],
            [0.075, 0.17, 0.075],
          );
    }
    for (let i = 0; i < 5; i++) {
      const x = -0.95 + i * 0.36;
      const high = 1 + (i % 2);
      for (let k = 0; k < high; k++)
        put(
          "drum",
          k ? "#e0c98a" : "#d6b569",
          [x, TOP + k * 0.09, Z],
          [0.28, 0.085, 0.28],
        );
    }
    put("box", PALE, [0.98, TOP, Z], [0.4, 0.05, 0.4]);
    put("box", IRON, [0.98, TOP + 0.05, Z], [0.05, 0.02, 0.3], { y: 0.5 });
    if (!open)
      for (let i = 0; i < 5; i++)
        put(
          "drum",
          "#cda85a",
          [-0.9 + i * 0.44, SHELF[i % 2], BACK],
          [0.2, 0.1, 0.2],
        );
  },
  merchant(put, open) {
    for (let i = 0; i < 5; i++)
      put(
        "jar",
        i % 2 ? CLAY : "#c78e62",
        [-1.12 + i * 0.27, 0, open ? -2.05 : -1.98],
        1,
        { x: 0.08, z: spread(i, 3) * 0.12 },
      );
    for (let i = 0; i < 3; i++)
      put("jar", "#a86a42", [1.16, 0, -1.62 - i * 0.2], [0.8, 0.8, 0.8]);
    for (let i = 0; i < 4; i++)
      put(
        "jug",
        ["#5b2433", "#b5764a", "#7b8045", "#8c5a3a"][i],
        [-0.95 + i * 0.27, TOP, Z],
        1.15,
      );
    // Jars sunk in the counter, and a dipper.
    for (const x of [0.35, 0.8]) {
      put("drum", "#e0d2b4", [x, TOP, Z], [0.36, 0.035, 0.36]);
      put("drum", "#3a1a22", [x, TOP + 0.03, Z], [0.28, 0.01, 0.28]);
    }
    put("box", BRONZE, [0.58, TOP + 0.03, Z + 0.1], [0.3, 0.02, 0.03], {
      y: 0.4,
    });
  },
  spicer(put, open) {
    const dust = [
      "#2f2a26",
      "#c98a2a",
      "#9c4a24",
      "#d9c06a",
      "#6e7a3c",
      "#7a3b2a",
    ];
    for (let i = 0; i < 6; i++) {
      const x = -1.02 + i * 0.36;
      const z = Z + (i % 2 ? 0.1 : -0.1);
      put("tub", "#cdb88d", [x, TOP, z], [0.32, 0.16, 0.32]);
      put("heap", dust[i], [x, TOP + 0.15, z], [0.28, 0.13, 0.28]);
    }
    // Scales, and bunches drying overhead.
    put("drum", BRONZE, [1.08, TOP, Z], [0.12, 0.02, 0.12]);
    put("drum", BRONZE, [1.08, TOP, Z], [0.025, 0.42, 0.025]);
    put("box", BRONZE, [1.08, TOP + 0.4, Z], [0.02, 0.02, 0.42]);
    for (const s of [-1, 1])
      put("bowl", BRONZE, [1.08, TOP + 0.17, Z + s * 0.19], 0.55);
    for (let i = 0; i < 7; i++)
      put(
        "heap",
        i % 2 ? "#7c7a45" : "#8c5f3a",
        [-1 + i * 0.33, 1.86, -1.05],
        [0.13, 0.3, 0.13],
      );
    if (!open)
      for (let i = 0; i < 8; i++)
        put("jug", i % 3 ? CLAY : "#d2c3a1", [
          -1.05 + i * 0.3,
          SHELF[i % 2],
          BACK,
        ]);
  },
  potter(put, open) {
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 3 + (i % 3); k++)
        put("bowl", "#a63f28", [-1 + i * 0.36, TOP + k * 0.035, Z], 1.05);
    for (let i = 0; i < 6; i++) {
      const x = 0.5 + (i % 3) * 0.24;
      const z = Z - 0.12 + Math.floor(i / 3) * 0.24;
      put("ball", "#c07c4d", [x, TOP + 0.03, z], [0.13, 0.07, 0.17]);
      put("ball", "#b06f43", [x, TOP + 0.035, z + 0.09], [0.05, 0.045, 0.08]);
    }
    for (let i = 0; i < 4; i++)
      put("jar", i % 2 ? "#b5764a" : "#9a5534", [
        -1.1 + i * 0.7,
        0,
        open ? -2.02 : -1.98,
      ]);
    if (!open)
      for (let i = 0; i < 9; i++)
        put(i % 2 ? "bowl" : "jug", i % 2 ? "#a63f28" : CLAY, [
          -1.1 + i * 0.27,
          SHELF[i % 2],
          BACK,
        ]);
  },
  draper(put, open) {
    const dyes = [
      "#8e2f3a",
      "#3f5f7d",
      "#c29a4a",
      "#5f7442",
      "#d6ccb8",
      "#7a4a63",
    ];
    // Bolts on the board, lengths hung behind, sandals in pairs.
    for (let i = 0; i < 5; i++)
      put(
        "drum",
        dyes[i],
        [-1 + i * 0.2, TOP + 0.08 + (i % 2) * 0.09, Z - 0.26],
        [0.16, 0.52, 0.16],
        { x: Math.PI / 2 },
      );
    for (let i = 0; i < 4; i++)
      put(
        "box",
        dyes[(i + 2) % 6],
        [0.12, TOP + i * 0.06, Z],
        [0.36, 0.055, 0.42],
        { y: spread(i, 1) * 0.2 },
      );
    for (let i = 0; i < 6; i++) {
      const x = 0.52 + Math.floor(i / 2) * 0.25 + (i % 2) * 0.1;
      put("box", "#7d5533", [x, TOP, Z + 0.05], [0.08, 0.025, 0.24]);
      put("box", "#5a3a22", [x, TOP + 0.02, Z + 0.1], [0.085, 0.045, 0.04]);
    }
    const z = open ? -2.08 : WALL + 0.05;
    for (let i = 0; i < 5; i++)
      put(
        "box",
        dyes[(i * 2 + 1) % 6],
        [-1.02 + i * 0.51, 0.95 + (i % 2) * 0.12, z + (i % 2) * 0.03],
        [0.46, 1.3, 0.03],
      );
  },
  glazier(put, open) {
    const tints = ["#8fc3b8", "#6ea6b4", "#b9d3a0", "#d3b06a", "#7f8fc0"];
    for (let i = 0; i < 12; i++)
      put(
        "flask",
        tints[i % 5],
        [-1.05 + (i % 6) * 0.26, TOP, Z - 0.12 + Math.floor(i / 6) * 0.24],
        0.9 + spread(i, 2) * 0.5,
      );
    for (let i = 0; i < 3; i++)
      put("bowl", tints[i + 1], [0.62 + i * 0.27, TOP, Z], 0.85);
    // Bigger ones up behind, on a stand of its own in the open.
    if (open)
      for (const y of [1.15, 1.65])
        put("box", WOOD, [0, y, BACK], [HALF * 2, 0.04, 0.2]);
    for (let i = 0; i < 12; i++)
      put(
        i % 4 === 3 ? "jug" : "flask",
        tints[(i * 2) % 5],
        [-1.15 + (i % 6) * 0.45, SHELF[Math.floor(i / 6)], BACK],
        1.35,
      );
  },
  smith(put) {
    // Heads and hafts in rows on the board; more on the wall behind.
    for (let i = 0; i < 5; i++) {
      const x = -1 + i * 0.34;
      put("box", PALE, [x, TOP, Z + 0.05], [0.035, 0.035, 0.42]);
      put(
        "box",
        IRON,
        [x, TOP, Z - 0.17],
        i % 2 ? [0.2, 0.05, 0.08] : [0.13, 0.08, 0.07],
      );
    }
    put("box", WOOD, [0.98, TOP, Z], [0.32, 0.1, 0.32]);
    put("box", IRON, [0.98, TOP + 0.1, Z], [0.36, 0.1, 0.13]);
    put("heap", IRON, [1.2, TOP + 0.15, Z], [0.1, 0.16, 0.09], {
      z: -Math.PI / 2,
    });
    for (let i = 0; i < 6; i++) {
      const x = -1.05 + i * 0.42;
      put("box", PALE, [x, 1.72, BACK - 0.05], [0.04, 0.55, 0.04]);
      put(
        "box",
        "#5d5c60",
        [x, 2.1, BACK - 0.04],
        i % 2 ? [0.24, 0.12, 0.04] : [0.16, 0.2, 0.03],
      );
    }
    for (let i = 0; i < 5; i++)
      put(
        "ball",
        "#c07c4d",
        [-0.9 + i * 0.44, SHELF[0] + 0.03, BACK],
        [0.13, 0.08, 0.17],
      );
  },
  cook(put) {
    // Hot jars sunk in the counter, steaming; a hearth and its pot.
    for (const x of [-0.95, -0.42, 0.11]) {
      put("drum", "#cfc2a6", [x, TOP, Z], [0.44, 0.03, 0.44]);
      put("drum", "#6b3a1d", [x, TOP + 0.025, Z], [0.34, 0.012, 0.34]);
    }
    for (let i = 0; i < 6; i++)
      put(
        "ball",
        "#d6ad62",
        [-0.95 + (i % 3) * 0.05 - 0.05, TOP + 0.03, Z + (i % 2) * 0.08 - 0.04],
        0.05,
      );
    for (let k = 0; k < 4; k++)
      put("bowl", CLAY, [0.55, TOP + k * 0.035, Z], 1);
    for (let i = 0; i < 3; i++)
      put(
        "ball",
        "#b07a3e",
        [0.86 + i * 0.17, TOP + 0.05, Z - 0.02 + i * 0.05],
        [0.24, 0.13, 0.24],
      );
    put("box", "#8a4a34", [1.02, 0, -1.85], [0.62, 0.7, 0.55]);
    put("drum", "#e07a2c", [1.02, 0.69, -1.85], [0.3, 0.025, 0.3]);
    put("tub", IRON, [1.02, 0.74, -1.85], [0.4, 0.26, 0.4]);
    for (let i = 0; i < 7; i++)
      put(i % 3 ? "jug" : "bowl", i % 2 ? CLAY : "#9a5534", [
        -1.1 + i * 0.27,
        SHELF[i % 2],
        BACK,
      ]);
  },
  barber(put) {
    // Razors, a bronze mirror, oils and folded linen.
    put("drum", BRONZE, [-0.85, TOP + 0.2, Z - 0.05], [0.3, 0.02, 0.3], {
      x: 1.25,
    });
    put("box", BRONZE, [-0.85, TOP, Z - 0.05], [0.03, 0.12, 0.03]);
    for (let i = 0; i < 3; i++) {
      put("box", IRON, [-0.42 + i * 0.14, TOP, Z], [0.05, 0.012, 0.16]);
      put("box", WOOD, [-0.42 + i * 0.14, TOP, Z + 0.12], [0.025, 0.02, 0.1]);
    }
    for (let k = 0; k < 4; k++)
      put("box", LINEN, [0.22, TOP + k * 0.04, Z], [0.34, 0.036, 0.26]);
    put("bowl", BRONZE, [0.62, TOP, Z], 1.2);
    for (let i = 0; i < 3; i++)
      put("flask", ["#d3b06a", "#8fc3b8", "#b9d3a0"][i], [
        0.88 + i * 0.13,
        TOP,
        Z,
      ]);
    // The chair, waiting inside.
    put("box", WOOD, [-0.95, 0.42, -1.78], [0.5, 0.05, 0.46]);
    for (const [x, z] of [
      [-1.16, -1.58],
      [-0.74, -1.58],
      [-1.16, -1.98],
      [-0.74, -1.98],
    ])
      put("box", WOOD, [x, 0, z], [0.05, 0.43, 0.05]);
    put("box", WOOD, [-0.95, 0.47, -2], [0.5, 0.5, 0.04]);
    for (let i = 0; i < 4; i++)
      put(
        "flask",
        ["#d3b06a", "#6ea6b4"][i % 2],
        [-0.2 + i * 0.35, SHELF[i % 2], BACK],
        1.2,
      );
  },
  banker(put) {
    // Coins in piles, tablets, a pair of scales, and the iron-bound chest.
    for (let i = 0; i < 9; i++) {
      const high = 0.03 + (spread(i, 5) + 0.5) * 0.09;
      put(
        "drum",
        i % 3 ? "#c9a24a" : "#b8b4a8",
        [-1 + (i % 5) * 0.13, TOP, Z - 0.1 + Math.floor(i / 5) * 0.16],
        [0.075, high, 0.075],
      );
    }
    for (let i = 0; i < 3; i++)
      put("box", "#4a3323", [0, TOP + i * 0.03, Z], [0.24, 0.026, 0.32], {
        y: spread(i, 7) * 0.5,
      });
    put("drum", BRONZE, [0.75, TOP, Z], [0.16, 0.02, 0.16]);
    put("drum", BRONZE, [0.75, TOP, Z], [0.03, 0.5, 0.03]);
    put("box", BRONZE, [0.75, TOP + 0.48, Z], [0.5, 0.02, 0.02]);
    for (const s of [-1, 1])
      put("bowl", BRONZE, [0.75 + s * 0.23, TOP + 0.18, Z], 0.65);
    put("box", "#5a3d28", [0.98, 0, -1.85], [0.7, 0.46, 0.44]);
    for (const x of [0.76, 1.2])
      put("box", IRON, [x, 0, -1.85], [0.06, 0.475, 0.455]);
    for (let i = 0; i < 9; i++)
      put(
        "drum",
        LINEN,
        [-1.05 + i * 0.24, SHELF[i % 2] + 0.05, BACK - 0.1],
        [0.08, 0.24, 0.08],
        { x: Math.PI / 2 },
      );
  },
};

const made = new Map<string, BufferGeometry>();
/** The whole of a trade's stall, or shop front, as one shape. */
export function stallShape(trade: TradeId, open: boolean) {
  const key = `${trade}${open ? "*" : ""}`;
  let g = made.get(key);
  if (!g) {
    const { put, done } = workbench();
    awning(put, trade, open);
    counter(put, open, AWNINGS[trade][1]);
    GOODS[trade](put, open);
    g = done();
    made.set(key, g);
  }
  return g;
}

/** What of them is solid. */
export function stallSolid(open: boolean): PropBox[] {
  const { z, d, w, h } = COUNTER;
  const posts = open ? [-0.48, -2.12] : [-0.48];
  return [
    [0, z, w, d, h],
    ...posts.flatMap((at): PropBox[] => [
      [-HALF, at, 0.1, 0.1, 2.3],
      [HALF, at, 0.1, 0.1, 2.3],
    ]),
  ];
}
