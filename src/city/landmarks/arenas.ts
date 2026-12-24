/**
 * Places of spectacle: the Colosseum, the Circus Maximus, the Stadium of
 * Domitian and the theatres of Marcellus and Pompey.
 */
import {
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Matrix4,
  Path,
  Shape,
  Vector3,
} from "three";
import type { Builder, MaterialKey } from "../kit/builder";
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
import { CAVEA, CIRCUS_SEATING, HEIGHT, TRACK } from "./circusPlan";
import {
  ARENA_A,
  ARENA_B,
  bayCentredStart,
  ellipseNormal,
  ellipsePoint,
  ellipseTangent,
  FACADE,
  FACADE_BAYS,
  GATES,
  halfWidthT,
  PASSAGE_WIDTH,
  RINGS,
  SAND,
  SEATING,
  STAIR,
  seatHeight,
  speedAt,
  TIERS,
  VOMITORIA,
} from "./colosseumPlan";

/* ------------------------------------------------------------ Colosseum */

/**
 * The seating sweeps round the arena in bands, so that gaps can be left in
 * some of them: the gates in the arena wall, and the mouths of the vomitoria
 * cut into the lower rows of a tier.
 */
function ellipseBand(
  b: Builder,
  mat: MaterialKey,
  profile: readonly (readonly [number, number])[],
  gaps: readonly [number, number][],
) {
  const TAU = Math.PI * 2;
  const ranges: [number, number][] = [];
  if (gaps.length === 0) ranges.push([0, TAU]);
  else {
    const sorted = [...gaps].sort((a, c) => a[0] - c[0]);
    for (let i = 0; i < sorted.length; i++) {
      const next = sorted[(i + 1) % sorted.length];
      ranges.push([
        sorted[i][1],
        next[0] + (i === sorted.length - 1 ? TAU : 0),
      ]);
    }
  }
  const rows = profile.length;
  for (const [t0, t1] of ranges) {
    const cols = Math.max(2, Math.ceil(((t1 - t0) / TAU) * 192) + 1);
    const pos = new Float32Array(cols * rows * 3);
    for (let i = 0; i < cols; i++) {
      const t = t0 + ((t1 - t0) * i) / (cols - 1);
      for (let k = 0; k < rows; k++) {
        const [o, y] = profile[k];
        const [x, z] = ellipsePoint(t, o);
        const j = (i * rows + k) * 3;
        pos[j] = x;
        pos[j + 1] = y;
        pos[j + 2] = z;
      }
    }
    const index: number[] = [];
    for (let i = 0; i < cols - 1; i++) {
      for (let k = 0; k < rows - 1; k++) {
        const a = i * rows + k;
        const c = (i + 1) * rows + k;
        index.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setIndex(index);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    b.add(mat, flat);
    g.dispose();
    flat.dispose();
  }
}

/** Index of a point of the seating's cross-section. */
function seatingPoint(o: number, y: number) {
  const i = SEATING.findIndex(
    ([po, py]) => Math.abs(po - o) < 1e-6 && Math.abs(py - y) < 1e-6,
  );
  if (i < 0) throw new Error(`no seating point at ${o}, ${y}`);
  return i;
}

/**
 * A wall standing along the normal at t, from o0 to o1, up to the underside
 * of the seats, with openings (each from its own sill up).
 */
function radialWall(
  b: Builder,
  t: number,
  o0: number,
  o1: number,
  depth: number,
  doors: { o: number; w: number; sill: number; h: number; arch?: boolean }[],
) {
  const s = new Shape();
  s.moveTo(o0, 0);
  s.lineTo(o1, 0);
  s.lineTo(o1, seatHeight(o1 - 1e-4));
  for (let i = SEATING.length - 1; i >= 0; i--) {
    const [o, y] = SEATING[i];
    if (o > o0 && o < o1) s.lineTo(o, y);
  }
  s.lineTo(o0, seatHeight(o0 + 1e-4));
  s.lineTo(o0, 0);
  for (const d of doors) {
    const hole = new Path();
    const r = d.w / 2;
    hole.moveTo(d.o - r, d.sill);
    hole.lineTo(d.o + r, d.sill);
    if (d.arch) {
      hole.lineTo(d.o + r, d.sill + d.h - r);
      hole.absarc(d.o, d.sill + d.h - r, r, 0, Math.PI, false);
    } else {
      hole.lineTo(d.o + r, d.sill + d.h);
      hole.lineTo(d.o - r, d.sill + d.h);
    }
    hole.lineTo(d.o - r, d.sill);
    s.holes.push(hole);
  }
  const g = new ExtrudeGeometry(s, {
    depth,
    bevelEnabled: false,
    curveSegments: 6,
  }).translate(0, 0, -depth / 2);
  // Merged with the kit's parts, which carry no texture coordinates.
  g.deleteAttribute("uv");
  // Shape x runs out along the normal, y up, the extrusion along the tangent.
  const [ex, ez] = ellipsePoint(t);
  const [nx, nz] = ellipseNormal(t);
  const [tx, tz] = ellipseTangent(t);
  g.applyMatrix4(
    new Matrix4()
      .makeBasis(
        new Vector3(nx, 0, nz),
        new Vector3(0, 1, 0),
        new Vector3(tx, 0, tz),
      )
      .setPosition(ex, 0, ez),
  );
  b.add("travertine", g);
  g.dispose();
}

/** A box spanning t0..t1 at offsets o0..o1, from y up h: a step, a landing. */
function bandBox(
  b: Builder,
  t0: number,
  t1: number,
  o0: number,
  o1: number,
  y: number,
  h: number,
) {
  const tm = (t0 + t1) / 2;
  const om = (o0 + o1) / 2;
  const [x, z] = ellipsePoint(tm, om);
  const [tx, tz] = ellipseTangent(tm);
  const len = Math.abs(t1 - t0) * speedAt(tm, om) + 0.03;
  b.box("travertine", x, y, z, len, h, o1 - o0, Math.atan2(tz, tx));
}

export function colosseum(b: Builder) {
  const arena = ellipse(ARENA_A, ARENA_B, 160);
  b.sweep("paving", arena, true, [
    [0, 0.04],
    [50.5, 0.04],
    [50.5, 0.12],
    [84, 0.12],
  ]);
  b.add("sand", T.disc(64), 0, SAND, 0, 0, ARENA_A + 0.5, 1, ARENA_B + 0.5);

  // The seating, in bands, with the gates and the vomitoria's mouths cut out.
  const gates = GATES.map(({ t, width }): [number, number] => {
    const h = width / 2 / speedAt(t, 0);
    return [t - h, t + h];
  });
  const mouths = (tier: (typeof TIERS)[number]) =>
    VOMITORIA.filter((v) => v.tier === tier).map((v): [number, number] => {
      const h = halfWidthT(v, (v.from + v.cut) / 2);
      return [v.t - h, v.t + h];
    });
  const cutEnd = (tier: (typeof TIERS)[number]) => {
    const v = VOMITORIA.find((x) => x.tier === tier) as (typeof VOMITORIA)[0];
    const k = Math.round(
      (v.cut - tier.o0) / ((tier.o1 - tier.o0) / tier.steps),
    );
    return seatingPoint(
      v.cut,
      tier.y0 + (k - 1) * ((tier.y1 - tier.y0) / tier.steps),
    );
  };
  const [t1, t2] = TIERS;
  const s1 = seatingPoint(t1.o0, t1.y0);
  const e1 = cutEnd(t1);
  const s2 = seatingPoint(t2.o0, t2.y0);
  const e2 = cutEnd(t2);
  ellipseBand(b, "marble", SEATING.slice(0, 2), gates);
  ellipseBand(b, "marble", SEATING.slice(1, s1 + 1), []);
  ellipseBand(b, "marble", SEATING.slice(s1, e1 + 1), mouths(t1));
  ellipseBand(b, "marble", SEATING.slice(e1, s2 + 1), []);
  ellipseBand(b, "marble", SEATING.slice(s2, e2 + 1), mouths(t2));
  ellipseBand(b, "marble", SEATING.slice(e2), []);

  // Ring walls under the seats: the corridors that carried the crowd round.
  // Where a vomitorium's passage goes through one, that bay has a door at
  // the passage's floor too.
  for (const [ri, ring] of RINGS.entries()) {
    const doors = new Map<number, number>();
    for (const v of VOMITORIA) {
      if (v.ring === ri) {
        doors.set(Math.round((v.t / (Math.PI * 2)) * ring.bays), v.floor);
      }
    }
    for (let k = 0; k < ring.bays; k++) {
      const ta = ((k - 0.5) / ring.bays) * Math.PI * 2;
      const tb = ((k + 0.5) / ring.bays) * Math.PI * 2;
      const [ax, az] = ellipsePoint(ta, ring.o);
      const [bx, bz] = ellipsePoint(tb, ring.o);
      const w = Math.hypot(bx - ax, bz - az) + 0.05;
      const rot = Math.atan2(bz - az, bx - ax);
      const cx = (ax + bx) / 2;
      const cz = (az + bz) / 2;
      const arch = { x: 0, w: Math.min(ring.arch.w, w * 0.7), h: ring.arch.h };
      const sill = doors.get(k % ring.bays);
      if (sill === undefined) {
        b.add(
          "travertine",
          T.arcade(w, ring.top, ring.depth, [arch]),
          cx,
          0,
          cz,
          rot,
        );
      } else {
        b.add(
          "travertine",
          T.arcade(w, sill, ring.depth, [arch]),
          cx,
          0,
          cz,
          rot,
        );
        b.add(
          "travertine",
          T.arcade(w, ring.top - sill, ring.depth, [{ x: 0, w: 2.4, h: 2.4 }]),
          cx,
          sill,
          cz,
          rot,
        );
      }
    }
  }

  // The vomitoria: a passage on a vaulted floor between two walls, out onto
  // the seats, and the stair that climbs to it along the corridor behind.
  for (const v of VOMITORIA) {
    const h = halfWidthT(v, (v.from + v.cut) / 2);
    const slabW = PASSAGE_WIDTH + 0.6;
    const [mx, mz] = ellipsePoint(v.t, (v.from + v.to) / 2);
    const [nx, nz] = ellipseNormal(v.t);
    b.box(
      "travertine",
      mx,
      v.floor - 0.4,
      mz,
      v.to - v.from,
      0.4,
      slabW,
      Math.atan2(nz, nx),
    );

    // Below the floor, doorways keep the corridors under it open.
    const under =
      v.ring === 0
        ? [{ o: 5, w: 2.2, sill: 0, h: 3.4, arch: true }]
        : [{ o: 19, w: 2.6, sill: 0, h: 4.4, arch: true }];
    const stairDoor = {
      o: (v.stair.o0 + v.stair.o1) / 2,
      w: v.stair.o1 - v.stair.o0 - 0.2,
      sill: v.floor,
      h: 2.4,
    };
    radialWall(b, v.t - h, v.from, v.to, 0.7, [...under, stairDoor]);
    radialWall(b, v.t + h, v.from, v.to, 0.7, under);

    // The stair comes up along the corridor towards the passage, ending at
    // the door in its wall.
    const om = (v.stair.o0 + v.stair.o1) / 2;
    const top = v.t - h - 0.35 / speedAt(v.t, om);
    const dt = STAIR.tread / speedAt(top, om);
    const n = Math.ceil(v.floor / STAIR.rise);
    for (let j = 0; j < n; j++) {
      const height = v.floor - j * STAIR.rise;
      if (height <= 0.05) break;
      bandBox(
        b,
        top - (j + 1) * dt,
        top - j * dt,
        v.stair.o0,
        v.stair.o1,
        0,
        height,
      );
    }
  }

  // Eighty bays, three storeys of arches and the solid attic: 48 m. An arch
  // is centred on each axis, where the four main entrances were.
  const t0 = bayCentredStart(FACADE, FACADE_BAYS);
  const facade = Array.from({ length: 160 }, (_, i) =>
    ellipsePoint(t0 + (i / 160) * Math.PI * 2),
  );
  arcadeAlong(b, {
    path: facade,
    closed: true,
    offset: FACADE,
    bays: FACADE_BAYS,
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
  /** The seats' cross-section, step by step; else plain slopes. */
  seating?: [number, number][];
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
    o.seating ?? [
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
    length: TRACK.length,
    arenaW: TRACK.width,
    cavea: CAVEA,
    height: HEIGHT,
    seating: CIRCUS_SEATING,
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
