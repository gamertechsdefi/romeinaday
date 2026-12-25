/**
 * New Street (see homes/plan.ts): five houses in a row, the player's the
 * middle one, open to walk into; the wall for the great banners across from
 * them; a church at one end, a mosque at the other, each with its door on
 * the street; and a garden behind the banners. What changes from player to
 * player (the home's furnishings) and the pictures are drawn on top, in
 * homes/Home.tsx and homes/Street.tsx.
 *
 * Also the balloon's landing ground beside the museum.
 */
import { PAD_R, PAD_TOP } from "../balloon/place";
import {
  BANNER_Y,
  BANNER_Z,
  BANNERS,
  CHURCH,
  DOOR,
  FRONT,
  HOME,
  HOUSE_W,
  HOUSE_WALL,
  MOSQUE,
  STREET,
} from "../homes/plan";
import type { Builder, MaterialKey } from "../kit/builder";
import { arc, colonnade, column, dome, gable, spread } from "../kit/parts";
import { T } from "../kit/templates";
import { mulberry32 } from "../lib/geo";

type Hole = { a: number; b: number; y0: number; y1: number };

/**
 * A straight wall along x (or z), pierced by square-headed openings that do
 * not overlap each other side to side.
 */
function wall(
  b: Builder,
  mat: MaterialKey,
  along: "x" | "z",
  from: number,
  to: number,
  at: number,
  thick: number,
  y0: number,
  y1: number,
  holes: Hole[] = [],
) {
  const piece = (a: number, c: number, lo: number, hi: number) => {
    const mid = (a + c) / 2;
    if (along === "x") b.box(mat, mid, lo, at, c - a, hi - lo, thick);
    else b.box(mat, at, lo, mid, thick, hi - lo, c - a);
  };
  let done = from;
  for (const h of [...holes].sort((p, q) => p.a - q.a)) {
    piece(done, h.a, y0, y1);
    piece(h.a, h.b, y0, h.y0);
    piece(h.a, h.b, h.y1, y1);
    done = h.b;
  }
  piece(done, to, y0, y1);
}

/* ------------------------------------------------------------- the homes */

/** The windows beside the player's door: middles, half width, sill, head. */
export const WINDOWS = { x: [-3.2, 3.2], half: 0.55, y0: 1.35, y1: 2.5 };
const EAVES = 7.6;
const HOUSE_D = HOME.hz * 2 + HOUSE_WALL * 2;

/** What every house shows the street: shutters, a string course, a balcony. */
function facade(b: Builder, x: number, kind: number) {
  b.box("travertine", x, STREET, FRONT + 0.06, HOUSE_W, 0.55, 0.12);
  b.box(
    "marble",
    x,
    HOME.floor + HOME.high + 0.1,
    FRONT + 0.1,
    HOUSE_W,
    0.25,
    0.3,
  );
  for (const wx of [-3.6, 0, 3.6]) {
    // Upstairs: a dark window between two shutters.
    b.box("dark", x + wx, 5.1, FRONT + 0.03, 1.1, 1.5, 0.08);
    for (const s of [-1, 1])
      b.box("wood", x + wx + s * 0.85, 5.05, FRONT + 0.07, 0.55, 1.6, 0.1);
  }
  if (kind % 2 === 0) {
    // A balcony on beams.
    b.box("wood", x, 4.75, FRONT + 0.55, 6, 0.12, 1.1);
    for (const px of spread(-2.9, 2.9, 7))
      b.box("wood", x + px, 4.87, FRONT + 1.05, 0.08, 0.85, 0.08);
    b.box("wood", x, 5.7, FRONT + 1.05, 6, 0.09, 0.12);
  }
}

function roofed(b: Builder, x: number) {
  b.box("travertine", x, EAVES, HOME.z, HOUSE_W + 0.2, 0.25, HOUSE_D + 0.8);
  gable(
    b,
    "roof",
    x,
    EAVES + 0.25,
    HOME.z,
    HOUSE_D + 0.8,
    HOUSE_W,
    2.1,
    Math.PI / 2,
    "stucco",
  );
}

/** The player's own house: one room, open to the street. */
function home(b: Builder) {
  const { floor, high, hx, hz, x, z } = HOME;
  const out = HOUSE_W / 2;
  const top = floor + high;
  b.box("tufa", x, 0, z, HOUSE_W, floor, HOUSE_D);
  b.box("tufa", x, 0, FRONT + 0.35, DOOR.w + 1, floor - 0.02, 0.7);
  // The side walls and the back, up to the ceiling.
  for (const s of [-1, 1])
    b.box(
      "stucco",
      x + s * ((hx + out) / 2),
      floor,
      z,
      out - hx,
      high,
      HOUSE_D,
    );
  b.box("stucco", x, floor, z - hz - HOUSE_WALL / 2, hx * 2, high, HOUSE_WALL);
  wall(
    b,
    "stucco",
    "x",
    x - hx,
    x + hx,
    FRONT - HOUSE_WALL / 2,
    HOUSE_WALL,
    floor,
    top,
    [
      { a: x - DOOR.w / 2, b: x + DOOR.w / 2, y0: floor, y1: floor + DOOR.h },
      ...WINDOWS.x.map((wx) => ({
        a: x + wx - WINDOWS.half,
        b: x + wx + WINDOWS.half,
        y0: floor + WINDOWS.y0,
        y1: floor + WINDOWS.y1,
      })),
    ],
  );
  // The storey over it, let to somebody else.
  b.box("stucco", x, top, z, HOUSE_W, EAVES - top, HOUSE_D);
  facade(b, x, 0);
  roofed(b, x);
  // The doorway, in marble, its two leaves standing open.
  for (const s of [-1, 1]) {
    const px = x + s * (DOOR.w / 2 + 0.16);
    b.box("marble", px, floor, FRONT + 0.1, 0.32, DOOR.h + 0.3, 0.22);
    b.box(
      "wood",
      x + s * (DOOR.w / 2 + 0.5),
      floor + 0.02,
      FRONT + 0.27,
      0.95,
      DOOR.h - 0.05,
      0.07,
    );
  }
  b.box("marble", x, floor + DOOR.h, FRONT + 0.12, DOOR.w + 0.9, 0.35, 0.3);
  for (const wx of WINDOWS.x)
    for (const s of [-1, 1])
      b.box(
        "wood",
        x + wx + s * (WINDOWS.half + 0.32),
        floor + WINDOWS.y0,
        FRONT + 0.05,
        0.55,
        WINDOWS.y1 - WINDOWS.y0,
        0.08,
      );
}

function neighbour(b: Builder, x: number, kind: number) {
  const mat = (["limewash", "ochre", "ochre", "limewash"] as const)[kind];
  b.box(mat, x, 0, HOME.z, HOUSE_W, EAVES, HOUSE_D);
  facade(b, x, kind + 1);
  roofed(b, x);
  b.box("wood", x, STREET, FRONT + 0.08, 1.7, 2.75, 0.16);
  b.box("marble", x, STREET + 2.75, FRONT + 0.1, 2.3, 0.3, 0.3);
  for (const s of [-1, 1]) {
    b.box("marble", x + s * 1, STREET, FRONT + 0.1, 0.28, 2.75, 0.24);
    b.box("dark", x + s * 3.4, 1.8, FRONT + 0.03, 1.1, 1.2, 0.08);
    b.box("marble", x + s * 3.4, 1.62, FRONT + 0.1, 1.4, 0.16, 0.24);
  }
}

/* ----------------------------------------------------------- the banners */

function banners(b: Builder) {
  const z = BANNER_Z + 0.6;
  const w = 29.8;
  const high = BANNER_Y + BANNERS[1].h + 0.7;
  b.box("travertine", 0, STREET, z, w + 0.8, 0.9, 1.5);
  b.box("brick", 0, STREET, z, w, high, 0.9);
  b.box("travertine", 0, STREET + high, z, w + 0.8, 0.45, 1.5);
  // A plain pilaster between two boards, and at the ends; behind, arches.
  for (const x of [-14.6, -6.7, 6.7, 14.6]) {
    b.box("travertine", x, STREET, z, 0.5, high, 1.2);
    b.cyl("gilt", x, STREET + high + 0.45, z, 0.28, 0.7, 10, 0.3);
  }
  for (const x of spread(-12, 12, 7)) {
    b.add(
      "stucco",
      T.arcade(2.6, 6.4, 0.2, [{ x: 0, w: 1.9, h: 5.6 }]),
      x,
      1.1,
      z + 0.5,
    );
  }
  // Two benches to look at them from, out of the way of the door.
  for (const x of [-6, 6]) {
    b.box("marble", x, STREET + 0.4, -3.4, 2.6, 0.1, 0.6);
    for (const s of [-1, 1])
      b.box("marble", x + s, STREET, -3.4, 0.2, 0.4, 0.5);
  }
}

function garden(b: Builder) {
  const rng = mulberry32(811);
  b.box("garden", 0, STREET, 19.4, 62, 0.08, 23);
  b.box("sand", 0, STREET, 19.4, 3, 0.11, 23);
  b.box("sand", 0, STREET, 19.4, 62, 0.11, 3);
  // A round basin where the paths cross.
  b.at(0, 0, 19.4, 0, () => {
    b.sweep("marble", arc(3, 0, Math.PI * 2, 32), false, [
      [0.3, STREET],
      [0.3, STREET + 0.6],
      [-0.2, STREET + 0.6],
      [-0.2, STREET],
    ]);
    b.add("water", T.disc(), 0, STREET + 0.45, 0, 0, 2.9, 1, 2.9);
    b.cyl("marble", 0, STREET, 0, 0.3, 1.5, 12);
    b.cyl("marble", 0, STREET + 1.4, 0, 0.5, 0.35, 16, 2.2);
  });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      // Box hedges round each bed, and trees in it.
      const x = sx * 16.5;
      const z = 19.4 + sz * 6.8;
      b.box("foliage", x, STREET, z + sz * 4.2, 27, 0.8, 0.6);
      b.box("foliage", x, STREET, z - sz * 4.2, 27, 0.8, 0.6);
      for (let i = 0; i < 4; i++) {
        const tx = x - 10.5 + i * 7 + (rng() - 0.5) * 2;
        const tz = z + (rng() - 0.5) * 3;
        if ((i + (sx > 0 ? 1 : 0)) % 2) {
          b.cyl("wood", tx, STREET, tz, 0.26, 3.6, 6);
          b.add("foliage", T.dome(10), tx, 2.7, tz, i, 2.4, 2.6, 2.4);
        } else {
          b.add("foliage", T.cone(6), tx, STREET, tz, 0, 1, 7.5, 1);
        }
      }
    }
}

/* ------------------------------------------------------------ the church */

/**
 * A small basilica as Constantine built them: a nave lit from above, two
 * aisles behind columns, the altar before an apse, a porch on the street.
 */
function church(b: Builder) {
  const { hx, hz, floor } = CHURCH;
  const nave = 3.4;
  const t = 0.5;
  const aisleTop = 5.1;
  const naveTop = 9.6;
  const len = hx * 2 + t * 2;
  b.at(CHURCH.x, 0, CHURCH.z, 0, () => {
    b.box("travertine", 0, 0, 0, len + 0.6, floor - 0.03, hz * 2 + 1.6);
    b.box("marble", 0, 0, 0, hx * 2, floor, hz * 2);
    // A strip of red porphyry up the nave.
    b.box("redGranite", 0.6, floor, 0, hx * 2 - 4, 0.012, 1.4);

    // Outer walls, a row of windows in each.
    const lights = spread(-8.4, 8.4, 5).map((x) => ({
      a: x - 0.5,
      b: x + 0.5,
      y0: 2.4,
      y1: 4.1,
    }));
    for (const s of [-1, 1]) {
      const z = s * (hz + t / 2);
      wall(b, "brick", "x", -hx - t, hx + t, z, t, floor, aisleTop, lights);
      // Limewashed within, over a painted red dado.
      wall(
        b,
        "limewash",
        "x",
        -hx,
        hx,
        s * (hz - 0.03),
        0.06,
        floor,
        aisleTop,
        lights,
      );
      b.box("redGranite", 0, floor, s * (hz - 0.05), hx * 2, 1.2, 0.1);
      // The nave: columns, and a wall with windows over them.
      colonnade(
        b,
        "marble",
        -hx + 1.6,
        s * nave,
        hx - 1.2,
        s * nave,
        floor,
        3.9,
        0.27,
        7,
      );
      b.box("marble", 0, floor + 3.9, s * nave, hx * 2, 0.4, 0.7);
      wall(
        b,
        "limewash",
        "x",
        -hx - t,
        hx + t,
        s * nave,
        0.45,
        floor + 4.3,
        naveTop,
        spread(-8.4, 8.4, 6).map((x) => ({
          a: x - 0.55,
          b: x + 0.55,
          y0: 7.2,
          y1: 8.9,
        })),
      );
      b.box("gilt", 0, 6.35, s * (nave - 0.24), hx * 2, 0.12, 0.05);
      // The aisle's roof, leaning on the nave.
      b.sweep(
        "roof",
        [
          [-hx - t, s * nave],
          [hx + t, s * nave],
        ],
        false,
        [
          [0.2, 6.5],
          [hz - nave + 1, aisleTop + 0.1],
          [hz - nave + 1, aisleTop],
          [0.2, aisleTop],
        ],
        (x) => [x, 0],
      );
    }

    // The front: a screen over the aisles, the door, a round of light.
    const door = { a: -1.3, b: 1.3, y0: floor, y1: floor + 3.6 };
    const x = hx + t / 2;
    wall(b, "brick", "z", -hz - t, -nave, x, t, floor, 6.9);
    wall(b, "brick", "z", nave, hz + t, x, t, floor, 6.9);
    wall(b, "brick", "z", -nave, nave, x, t, floor, 6.6, [door]);
    wall(b, "brick", "z", -nave, nave, x, t, 6.6, naveTop, [
      { a: -0.9, b: 0.9, y0: 6.9, y1: 8.7 },
    ]);
    wall(b, "limewash", "z", -nave, nave, hx - 0.03, 0.06, floor, 6.6, [door]);
    for (const s of [-1, 1]) {
      b.box(
        "limewash",
        hx - 0.03,
        floor,
        s * ((hz + nave) / 2),
        0.06,
        4.4,
        hz - nave,
      );
      b.box("marble", hx + t + 0.05, floor, s * 1.5, 0.2, 3.6, 0.4);
      // Bronze-bound doors, open against the wall.
      b.box("wood", hx + t + 0.12, floor, s * 2.4, 0.1, 3.5, 1.25);
    }
    b.box("marble", hx + t + 0.05, floor + 3.6, 0, 0.3, 0.4, 3.6);

    // Behind the altar: walls either side of the apse, the apse, its shell.
    const back = -hx - t / 2;
    for (const s of [-1, 1]) {
      b.box("brick", back, floor, s * ((hz + t + 3) / 2), t, 6.4, hz + t - 3);
      b.box(
        "limewash",
        -hx + 0.03,
        floor,
        s * ((hz + 3) / 2),
        0.06,
        4.5,
        hz - 3,
      );
    }
    b.add(
      "limewash",
      T.arcade(6.4, naveTop - floor, t, [{ x: 0, w: 5.6, h: 6.6 }]),
      back,
      floor,
      0,
      Math.PI / 2,
    );
    b.at(-hx - t, 0, 0, 0, () => {
      const round = arc(3, Math.PI / 2, (Math.PI * 3) / 2, 24);
      b.sweep("brick", round, false, [
        [0.45, 0],
        [0.45, floor + 4],
      ]);
      b.sweep("limewash", round, false, [
        [0, floor],
        [0, floor + 4],
      ]);
      b.sweep("redGranite", round, false, [
        [-0.04, floor],
        [-0.04, floor + 1.6],
        [0, floor + 1.6],
      ]);
      const shell = (r: number) =>
        Array.from({ length: 9 }, (_, i) => {
          const a = (i / 8) * (Math.PI / 2);
          return [r * Math.cos(a) - 3, floor + 4 + r * Math.sin(a)] as const;
        });
      b.sweep("gilt", round, false, shell(3));
      b.sweep("roof", round, false, shell(3.5));
      b.cyl("marble", 0, 0, 0, 3.1, floor + 0.17, 32);
    });
    // The raised floor of the altar, the altar, and the cross behind it.
    b.box("marble", -hx + 1.5, floor, 0, 3.4, 0.17, 6);
    b.box("marble", -hx + 0.9, floor + 0.17, 0, 1, 0.95, 2);
    b.box("limewash", -hx + 0.9, floor + 1.12, 0, 1.12, 0.05, 2.2);
    b.box("crimson", -hx + 0.9, floor + 1.13, 0, 1.14, 0.045, 0.7);
    for (const s of [-1, 1]) {
      b.cyl("gilt", -hx + 0.9, floor + 1.17, s * 0.8, 0.07, 0.35, 8, 0.6);
      b.cyl("limewash", -hx + 0.9, floor + 1.52, s * 0.8, 0.035, 0.3, 8);
    }
    b.box("marble", -hx - 1.4, floor + 0.17, 0, 0.9, 0.7, 0.9);
    b.box("gilt", -hx - 1.4, floor + 0.87, 0, 0.16, 3.1, 0.2);
    b.box("gilt", -hx - 1.4, floor + 2.75, 0, 0.16, 0.2, 1.9);

    // Benches either side of the way up the nave.
    for (const bx of spread(-hx + 5.6, hx - 4, 6))
      for (const s of [-1, 1]) {
        b.box("wood", bx, floor + 0.42, s * 1.98, 0.45, 0.07, 2);
        b.box("wood", bx + 0.25, floor + 0.05, s * 1.98, 0.07, 0.92, 2);
        for (const e of [-0.9, 0.9])
          b.box("wood", bx, floor, s * 1.98 + e, 0.42, 0.42, 0.09);
      }

    // Roof over the nave, a ceiling under it, and the cross on the gable.
    b.box("wood", 0, naveTop, 0, len, 0.12, nave * 2 + 0.45);
    for (const cx of spread(-hx + 1.8, hx - 1.8, 8))
      b.box("wood", cx, naveTop - 0.28, 0, 0.26, 0.28, nave * 2 - 0.4);
    gable(
      b,
      "roof",
      0,
      naveTop + 0.12,
      0,
      nave * 2 + 1.3,
      len + 0.4,
      2,
      Math.PI / 2,
      "limewash",
    );
    b.box("gilt", hx + t, naveTop + 2.3, 0, 0.16, 2.1, 0.18);
    b.box("gilt", hx + t, naveTop + 3.5, 0, 0.16, 0.18, 1.3);

    // The porch on the street.
    const px = hx + t;
    b.box("travertine", px + 1.9, 0, 0, 3.8, floor - 0.02, 9);
    b.box("travertine", px + 4.05, 0, 0, 0.5, 0.34, 9);
    colonnade(
      b,
      "marble",
      px + 3.2,
      -3.9,
      px + 3.2,
      3.9,
      floor - 0.02,
      3.9,
      0.26,
      4,
    );
    b.box("marble", px + 1.85, floor + 3.88, 0, 3.6, 0.45, 9);
    b.sweep(
      "roof",
      [
        [px, -4.7],
        [px, 4.7],
      ],
      false,
      [
        [0, 6.1],
        [4.1, 4.9],
        [4.1, 4.82],
        [0, 4.82],
      ],
      (_x, z) => [0, z],
    );
  });
}

/* ------------------------------------------------------------ the mosque */

/** The pointed crescent that finishes a dome or a minaret. */
function finial(b: Builder, x: number, y: number, z: number, s: number) {
  b.cyl("gilt", x, y, z, 0.05 * s, 0.9 * s, 8);
  b.add("gilt", T.ball(), x, y + 0.45 * s, z, 0, 0.16 * s, 0.16 * s, 0.16 * s);
  b.add(
    "gilt",
    T.crescent(),
    x,
    y + 1.25 * s,
    z,
    Math.PI / 2,
    0.42 * s,
    0.42 * s,
    0.42 * s,
  );
}

/**
 * A small domed mosque: a walled court with a fountain for washing, a front
 * of three arches, a carpeted hall facing Mecca, and a minaret.
 */
function mosque(b: Builder) {
  const { hx, hz, floor, court } = MOSQUE;
  const t = 0.5;
  const top = floor + 6.4;
  b.at(MOSQUE.x, 0, MOSQUE.z, 0, () => {
    b.box("travertine", 0, 0, 0, hx * 2 + t * 2, floor, hz * 2 + t * 2);
    // Carpet from wall to wall, a line for each row to stand along.
    b.box("crimson", 0.2, floor, 0, hx * 2 - 0.5, 0.02, hz * 2 - 0.1);
    for (let x = -hx + 1.6; x < hx - 0.6; x += 1.3)
      b.box("gilt", x, floor, 0, 0.05, 0.026, hz * 2 - 0.4);

    // Side walls, windows high up; blue tiles inside to shoulder height.
    const lights = [-4.6, 0, 4.6].map((x) => ({
      a: x - 0.55,
      b: x + 0.55,
      y0: 2.9,
      y1: 5,
    }));
    for (const s of [-1, 1]) {
      const z = s * (hz + t / 2);
      wall(b, "limewash", "x", -hx - t, hx + t, z, t, floor, top, lights);
      b.box("faience", 0, floor, s * (hz - 0.03), hx * 2, 1.9, 0.06);
      b.box("gilt", 0, floor + 1.9, s * (hz - 0.04), hx * 2, 0.07, 0.08);
    }
    // The wall towards Mecca: two windows, and the niche between them.
    wall(b, "limewash", "z", -hz, hz, hx + t / 2, t, floor, top, [
      { a: -5.4, b: -4.3, y0: 2.9, y1: 5 },
      { a: -1.1, b: 1.1, y0: floor, y1: floor + 3 },
      { a: 4.3, b: 5.4, y0: 2.9, y1: 5 },
    ]);
    for (const s of [-1, 1])
      b.box(
        "faience",
        hx - 0.03,
        floor,
        s * ((hz + 1.6) / 2),
        0.06,
        1.9,
        hz - 1.6,
      );
    b.at(hx, 0, 0, 0, () => {
      const round = arc(1.1, -Math.PI / 2, Math.PI / 2, 14);
      b.sweep("faience", round, false, [
        [0, floor],
        [0, floor + 2],
        ...Array.from({ length: 7 }, (_, i) => {
          const a = ((i + 1) / 7) * (Math.PI / 2);
          return [
            1.1 * Math.cos(a) - 1.1,
            floor + 2 + 1.1 * Math.sin(a),
          ] as const;
        }),
      ]);
      b.sweep("limewash", round, false, [
        [0.25, 0],
        [0.25, floor + 3.2],
        [-1.1, floor + 3.2],
      ]);
      // Its frame.
      b.add(
        "faience",
        T.arcade(3.2, 3.9, 0.12, [{ x: 0, w: 2.2, h: 3.1 }]),
        -0.07,
        floor,
        0,
        Math.PI / 2,
      );
      b.box("gilt", -0.09, floor + 3.9, 0, 0.18, 0.12, 3.3);
    });
    // The pulpit, a flight of steps along the wall.
    for (let i = 0; i < 6; i++)
      b.box(
        "wood",
        hx - 3.1 + i * 0.42,
        floor,
        2.7,
        0.42,
        0.28 * (i + 1),
        0.95,
      );
    b.box("wood", hx - 0.5, floor, 2.7, 0.7, 1.75, 0.95);
    for (const s of [-1, 1])
      b.box("wood", hx - 0.8, floor + 1.7, 2.7 + s * 0.45, 0.08, 1.9, 0.08);
    b.add("faience", T.cone(8), hx - 0.5, floor + 3.6, 2.7, 0, 0.75, 1.1, 0.75);

    // The front on the court: three arches, never shut.
    const arches = [-5, 0, 5].map((x) => ({ x, w: 3, h: 4.3 }));
    b.add(
      "limewash",
      T.arcade(hz * 2 + t * 2, top - floor, t, arches),
      -hx - t / 2,
      floor,
      0,
      Math.PI / 2,
    );
    b.box("faience", -hx - t - 0.03, floor + 4.7, 0, 0.08, 0.6, hz * 2);
    b.box("gilt", -hx - t - 0.05, floor + 5.35, 0, 0.1, 0.08, hz * 2);

    // The roof, open to the drum in the middle, on four columns.
    const hole = 3;
    for (const s of [-1, 1]) {
      const d = hz + t - hole;
      b.box("limewash", 0, top, s * (hole + d / 2), hx * 2 + t * 2, 0.5, d);
      const w = hx + t - hole;
      b.box("limewash", s * (hole + w / 2), top, 0, w, 0.5, hole * 2);
      b.box("limewash", 0, top - 0.7, s * 3.3, hx * 2, 0.7, 0.6);
      b.box("limewash", s * 3.3, top - 0.7, 0, 0.6, 0.7, hz * 2);
      for (const u of [-1, 1])
        column(b, "marble", s * 3.3, floor, u * 3.3, 5.7, 0.28);
      b.box(
        "limewash",
        0,
        top + 0.5,
        s * (hz + t - 0.15),
        hx * 2 + t * 2,
        0.7,
        0.3,
      );
      b.box(
        "limewash",
        s * (hx + t - 0.15),
        top + 0.5,
        0,
        0.3,
        0.7,
        hz * 2 + t,
      );
    }
    const r = 4.3;
    const ring = arc(r, 0, Math.PI * 2, 40);
    b.sweep("limewash", ring, false, [
      [0, top + 0.5],
      [0, top + 1.3],
      [-0.3, top + 1.3],
      [-0.3, top + 0.5],
    ]);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.box(
        "limewash",
        Math.cos(a) * (r - 0.15),
        top + 1.3,
        Math.sin(a) * (r - 0.15),
        0.3,
        1.1,
        1,
        a,
      );
    }
    b.sweep("faience", ring, false, [
      [0.1, top + 2.4],
      [0.1, top + 2.8],
      [-0.32, top + 2.8],
      [-0.32, top + 2.4],
      [0.1, top + 2.4],
    ]);
    dome(b, "faience", 0, top + 2.8, 0, r, 0.92);
    dome(b, "limewash", 0, top + 2.75, 0, r - 0.25, 0.92);
    finial(b, 0, top + 2.7 + r * 0.92, 0, 1.3);
    // A ring of lamps let down from the dome.
    const hoop = arc(1.7, 0, Math.PI * 2, 28);
    b.sweep("bronze", hoop, false, [
      [0, 4],
      [0, 4.09],
      [-0.06, 4.09],
      [-0.06, 4],
    ]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      b.cyl(
        "gilt",
        Math.cos(a) * 1.67,
        3.84,
        Math.sin(a) * 1.67,
        0.05,
        0.17,
        8,
        1.7,
      );
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      b.cyl("bronze", Math.cos(a) * 1.67, 4, Math.sin(a) * 1.67, 0.012, 5.6, 4);
    }

    // The court: its wall and gate.
    const cx0 = -hx - t - court;
    const cx1 = -hx - t;
    b.box("marble", (cx0 + cx1) / 2, 0, 0, court, 0.26, hz * 2 + t * 2);
    for (const s of [-1, 1]) {
      b.box("limewash", (cx0 + cx1) / 2, 0, s * (hz + t / 2), court, 3.2, t);
      b.box(
        "faience",
        (cx0 + cx1) / 2,
        3.2,
        s * (hz + t / 2),
        court,
        0.14,
        t + 0.2,
      );
    }
    wall(b, "limewash", "z", -hz - t, hz + t, cx0 + 0.2, 0.4, 0, 3.2, [
      { a: -1.7, b: 1.7, y0: 0, y1: 3.2 },
    ]);
    for (const s of [-1, 1])
      b.box(
        "faience",
        cx0 + 0.2,
        3.2,
        s * ((hz + t + 1.7) / 2),
        0.6,
        0.14,
        hz + t - 1.7,
      );
    b.add(
      "limewash",
      T.arcade(5, 4.8, 0.9, [{ x: 0, w: 2.8, h: 3.6 }]),
      cx0 + 0.2,
      0,
      0,
      Math.PI / 2,
    );
    b.box("faience", cx0 - 0.27, 3.85, 0, 0.06, 0.6, 4.4);
    b.box("gilt", cx0 + 0.2, 4.8, 0, 1.1, 0.12, 5.2);
    // The fountain for washing, under a little roof.
    b.at(cx0 + 5, 0.26, 4.7, 0, () => {
      b.cyl("marble", 0, 0, 0, 1.25, 0.75, 8);
      b.add("water", T.disc(8), 0, 0.77, 0, 0, 1.05, 1, 1.05);
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * Math.PI * 2;
        b.cyl("marble", Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9, 0.09, 2.6, 8);
      }
      b.cyl("wood", 0, 2.6, 0, 2.3, 0.16, 8);
      b.add("faience", T.cone(8), 0, 2.76, 0, 0, 2.3, 1.1, 2.3);
    });
    // And an orange tree in a round bed.
    b.cyl("marble", cx0 + 5, 0.26, -4.7, 1.1, 0.4, 16);
    b.cyl("wood", cx0 + 5, 0.6, -4.7, 0.14, 1.9, 6);
    b.add("foliage", T.dome(12), cx0 + 5, 2.1, -4.7, 0, 1.6, 1.7, 1.6);

    // The minaret, at the corner of hall and court.
    b.at(-hx + 1.2, 0, -hz - t - 1.6, 0, () => {
      b.box("limewash", 0, 0, 0, 3.2, 8.5, 3.2);
      b.box("faience", 0, 8.5, 0, 3.4, 0.25, 3.4);
      b.cyl("limewash", 0, 8.75, 0, 1.25, 9.5, 12, 0.92);
      for (const y of [11.5, 15]) b.cyl("faience", 0, y, 0, 1.27, 0.3, 12);
      b.cyl("limewash", 0, 17.6, 0, 1.15, 0.65, 16, 1.6);
      b.cyl("faience", 0, 18.25, 0, 1.9, 0.15, 16);
      b.sweep("limewash", arc(1.8, 0, Math.PI * 2, 24), false, [
        [0, 18.4],
        [0, 19.2],
        [-0.1, 19.2],
        [-0.1, 18.4],
      ]);
      b.cyl("limewash", 0, 18.3, 0, 0.85, 3.4, 12);
      b.cyl("faience", 0, 21.7, 0, 1.15, 0.2, 16);
      b.add("faience", T.cone(12), 0, 21.9, 0, 0, 1.1, 2.9, 1.1);
      finial(b, 0, 24.6, 0, 0.9);
    });
  });
}

export function vicus(b: Builder) {
  b.box("paving", 0, 0, 0, 134, STREET, 64);
  home(b);
  [-24, -12, 12, 24].forEach((x, i) => {
    neighbour(b, x, i);
  });
  banners(b);
  garden(b);
  church(b);
  mosque(b);
  // Laurels in tubs along the houses.
  for (const x of [-18, -6, 6, 18]) {
    b.cyl("brick", x, STREET, FRONT + 0.75, 0.32, 0.55, 10, 1.25);
    b.add("foliage", T.dome(8), x, 0.7, FRONT + 0.75, 0, 0.6, 1.3, 0.6);
  }
}

/** Where the balloon is tied down: a wooden stage, posts, sandbags. */
export function balloonPad(b: Builder) {
  b.cyl("sand", 0, 0, 0, 11, 0.06, 40);
  b.cyl("travertine", 0, 0, 0, PAD_R, PAD_TOP - 0.05, 32);
  b.cyl("wood", 0, 0, 0, PAD_R - 0.25, PAD_TOP, 32);
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2;
    const x = Math.cos(a) * 5.6;
    const z = Math.sin(a) * 5.6;
    b.cyl("wood", x, 0, z, 0.14, 1, 8);
    b.cyl("bronze", x, 0.72, z, 0.17, 0.08, 8);
    b.cyl("stucco", x + 0.45, 0.05, z + 0.2, 0.28, 0.3, 8, 0.7);
    b.cyl("stucco", x - 0.2, 0.05, z + 0.5, 0.26, 0.28, 8, 0.7);
  }
}
