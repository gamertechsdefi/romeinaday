/**
 * Places of spectacle: the Colosseum, the Circus Maximus, the Stadium of
 * Domitian and the theatres of Marcellus and Pompey.
 */
import type { Builder } from "../kit/builder";
import {
  arc,
  arcadeAlong,
  colonnade,
  ellipse,
  FACE,
  grove,
  quadriporticus,
  temple,
  triumphalArch,
} from "../kit/parts";
import { T } from "../kit/templates";
import type { Pt } from "../lib/geo";
import { mulberry32 } from "../lib/geo";

/* ------------------------------------------------------------ Colosseum */

/** Arena semi-axes, in metres. */
const ARENA_A = 43.5;
const ARENA_B = 27.5;

/**
 * The seating, outwards from the arena wall: podium for the senators, then
 * three ranks of seats divided by walkways, up to the outer wall.
 */
const CAVEA: [number, number][] = [
  [-0.01, 0],
  [0, 4.2],
  [2.5, 4.2],
  [2.5, 5],
  [16, 13],
  [16, 15],
  [17, 15],
  [29, 23],
  [29, 25.5],
  [30, 25.5],
  [40, 32],
  [40, 35],
  [41, 35],
  [49.9, 41],
  [49.9, 44],
];

export function colosseum(b: Builder) {
  const arena = ellipse(ARENA_A, ARENA_B, 160);
  b.sweep("paving", arena, true, [
    [50.5, 0.12],
    [84, 0.12],
  ]);
  b.add("sand", T.disc(64), 0, 0.6, 0, 0, ARENA_A + 0.5, 1, ARENA_B + 0.5);
  b.sweep("marble", arena, true, CAVEA);
  // Eighty bays, three storeys of arches and the solid attic: 48 m.
  arcadeAlong(b, {
    path: arena,
    closed: true,
    offset: 51.2,
    bays: 80,
    depth: 2.6,
    storeys: [
      { h: 10.5, openW: 4.2, openH: 7.1 },
      { h: 11.8, openW: 4.2, openH: 7.6 },
      { h: 11.6, openW: 4.2, openH: 7.6 },
    ],
    attic: 14,
    columns: true,
  });

  // The Arch of Constantine, five years old in AD 320, astride the road
  // south between the Palatine and the Caelian.
  b.at(-110, 0, 87, -0.34, () => {
    triumphalArch(b, { w: 25.9, h: 21, d: 7.4, triple: true });
  });

  // The Meta Sudans, a cone-shaped fountain.
  b.cyl("paving", -96, 0, 7, 8, 1, 24);
  b.cyl("water", -96, 1, 7, 7, 0.2, 24);
  b.cyl("brick", -96, 0, 7, 3.2, 17, 12, 0.3);
  b.add("gilt", T.dome(), -96, 17, 7, 0, 0.9, 0.9, 0.9);
}

/* ------------------------------------------------------- circus & stadia */

type CircusOpts = {
  /** Overall length of the track, and its width. */
  length: number;
  arenaW: number;
  /** Depth and height of the seating. */
  cavea: number;
  height: number;
  storeys: { h: number; openW: number; openH: number }[];
  spina?: boolean;
  obelisk?: boolean;
};

/**
 * A racecourse along local x: starting gates (carceres) at -x, the turning
 * end curved at +x, seating all round.
 */
export function circus(b: Builder, o: CircusOpts) {
  const L = o.length;
  const R = o.arenaW / 2;
  const x0 = -L / 2;
  const xEnd = L / 2 - R;
  const n = Math.ceil((xEnd - x0) / 10);
  const path: Pt[] = [];
  for (let i = 0; i < n; i++) path.push([x0 + ((xEnd - x0) * i) / n, -R]);
  for (const [px, pz] of arc(R, -Math.PI / 2, Math.PI / 2, 24)) {
    path.push([xEnd + px, pz]);
  }
  for (let i = n - 1; i >= 0; i--) path.push([x0 + ((xEnd - x0) * i) / n, R]);
  const ref = (x: number): Pt => [Math.min(Math.max(x, x0), xEnd), 0];

  const c = o.cavea;
  const h = o.height;
  b.box("sand", 0, 0, 0, L, 0.35, o.arenaW + 2);
  b.sweep(
    "marble",
    path,
    false,
    [
      [0, 0],
      [0, 3.5],
      [1.5, 3.5],
      [1.5, 4.2],
      [c * 0.4, h * 0.45],
      [c * 0.4, h * 0.5],
      [c * 0.42, h * 0.5],
      [c * 0.8, h * 0.82],
      [c * 0.8, h * 0.86],
      [c * 0.82, h * 0.86],
      [c, h - 0.5],
      [c, h],
    ],
    ref,
  );
  arcadeAlong(b, {
    path,
    closed: false,
    offset: c + 1.2,
    ref,
    spacing: 6.5,
    depth: 2.4,
    storeys: o.storeys,
    columns: true,
  });

  // Towers closing the ends of the seating, and the starting gates between.
  for (const s of [-1, 1]) {
    b.box("travertine", x0 - 3, 0, s * (R + c / 2 + 1), 8, h + 3, c + 4);
  }
  arcadeAlong(b, {
    path: [
      [x0, -R],
      [x0, R],
    ],
    closed: false,
    offset: 0,
    ref: () => [x0 + 10, 0],
    bays: 12,
    depth: 6,
    storeys: [{ h: 8, openW: 3.6, openH: 6.5 }],
    attic: 3,
  });

  if (o.spina) {
    // The central barrier: water basins, turning posts, an obelisk.
    const sl = L * 0.6;
    const sc = (x0 + xEnd) / 2 + 10;
    b.box("marble", sc, 0, 0, sl, 1.6, 8);
    b.box("water", sc, 1.6, 0, sl - 6, 0.2, 5);
    for (const s of [-1, 1]) {
      const mx = sc + s * (sl / 2 + 3);
      b.cyl("marble", mx, 0, 0, 4, 2, 16);
      for (const dz of [-2, 0, 2]) {
        b.add("gilt", T.cone(8), mx, 2, dz, 0, 0.9, 7, 0.9);
      }
    }
    if (o.obelisk) {
      // Augustus's obelisk from Heliopolis: red granite, 23.7 m.
      b.box("marble", sc, 1.6, 0, 3.6, 3, 3.6);
      b.add(
        "redGranite",
        T.cyl(4, 0.65),
        sc,
        4.6,
        0,
        Math.PI / 4,
        1.7,
        23,
        1.7,
      );
      b.add("gilt", T.cone(4), sc, 27.6, 0, Math.PI / 4, 1.1, 2.2, 1.1);
    }
  }
}

export function circusMaximus(b: Builder) {
  circus(b, {
    length: 600,
    arenaW: 80,
    cavea: 30,
    height: 26,
    storeys: [
      { h: 9, openW: 3.8, openH: 6.6 },
      { h: 8.5, openW: 3.6, openH: 6 },
      { h: 8.5, openW: 3.6, openH: 6 },
    ],
    spina: true,
    obelisk: true,
  });
}

/** Domitian's stadium for athletics: curved end to the north. */
export function stadium(b: Builder) {
  b.at(0, 0, 0, -Math.PI / 2, () =>
    circus(b, {
      length: 270,
      arenaW: 52,
      cavea: 22,
      height: 20,
      storeys: [
        { h: 10, openW: 3.6, openH: 7.2 },
        { h: 10, openW: 3.6, openH: 7.2 },
      ],
    }),
  );
}

/* ---------------------------------------------------------------- theatres */

type TheatreOpts = {
  /** Orchestra radius and outer radius. */
  ro: number;
  r: number;
  h: number;
  storeys: { h: number; openW: number; openH: number }[];
  attic?: number;
};

/** A Roman theatre: seating curved towards +x, the stage building at -x. */
export function theatre(b: Builder, o: TheatreOpts) {
  const path = arc(o.ro, -Math.PI / 2, Math.PI / 2, 40);
  const c = o.r - o.ro;
  b.add("marble", T.disc(48), 0, 0.2, 0, 0, o.ro, 1, o.ro);
  b.sweep("marble", path, false, [
    [0, 0],
    [0, 1.2],
    [1.5, 1.2],
    [c * 0.45, o.h * 0.42],
    [c * 0.45, o.h * 0.47],
    [c * 0.47, o.h * 0.47],
    [c * 0.9, o.h * 0.85],
    [c * 0.9, o.h * 0.92],
    [c, o.h * 0.92],
    [c, o.h],
  ]);
  arcadeAlong(b, {
    path,
    closed: false,
    offset: c + 1,
    spacing: 6,
    depth: 2.4,
    storeys: o.storeys,
    attic: o.attic,
    columns: true,
  });
  for (const s of [-1, 1])
    b.box("travertine", -3, 0, s * (o.ro + c / 2), 6, o.h, c + 2);

  // Stage, and the tall columned wall behind it.
  const front = -o.ro * 0.25;
  b.box("marble", front, 0, 0, 10, 1.6, 2 * (o.ro + 6));
  const fx = front - 11;
  const fh = o.h * 0.95;
  b.box("travertine", fx, 0, 0, 12, fh, 2 * (o.r - 4));
  const tiers = 3;
  const th = fh / tiers;
  const span = o.ro + 4;
  for (let t = 0; t < tiers; t++) {
    colonnade(
      b,
      "marble",
      fx + 7,
      -span,
      fx + 7,
      span,
      t * th,
      th - 0.8,
      (th - 0.8) / 20,
      Math.round((2 * span) / 4) + 1,
    );
    b.box("marble", fx + 6.6, t * th + th - 0.8, 0, 2.4, 0.8, 2 * span + 2);
  }
  b.box("roof", front - 1, fh, 0, 14, 0.5, 2 * (o.ro + 6));
}

export function marcellus(b: Builder) {
  theatre(b, {
    ro: 19,
    r: 56,
    h: 32,
    storeys: [
      { h: 11, openW: 3.8, openH: 8 },
      { h: 11, openW: 3.8, openH: 8 },
    ],
    attic: 10,
  });
}

/** Pompey's theatre, with its temple on top and the great garden portico. */
export function pompey(b: Builder) {
  b.at(-85, 0, 0, Math.PI, () =>
    theatre(b, {
      ro: 28,
      r: 75,
      h: 30,
      storeys: [
        { h: 10, openW: 3.8, openH: 7.4 },
        { h: 10, openW: 3.8, openH: 7.4 },
      ],
      attic: 10,
    }),
  );
  // Temple of Venus Victrix, crowning the seating.
  b.at(-152, 30, 0, FACE.east, () =>
    temple(b, { w: 18, d: 24, podium: 2, colH: 10, front: 6 }),
  );
  b.at(70, 0, 0, 0, () => {
    quadriporticus(b, { w: 170, d: 140, depth: 9, h: 9, floor: "garden" });
    const rng = mulberry32(1955);
    for (const z of [-30, 0, 30]) grove(b, rng, 0, z, 50, 8);
  });
  // The Curia of Pompey at the far end, where Caesar fell.
  b.box("tufa", 146, 0, 0, 16, 16, 22);
}
