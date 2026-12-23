/**
 * The Ludus Magnus: the emperor's great gladiator school, beside the
 * Colosseum. Built from the plan in ludusPlan.ts. Walkable: in by the gate
 * from the Via Labicana or from the Colosseum's side, through the courtyard
 * with its corner fountains, into the arena by its two gates, and up the
 * stairs at either side onto the seats.
 */
import {
  ExtrudeGeometry,
  Matrix4,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from "three";
import type { Builder, MaterialKey } from "../kit/builder";
import { column, gable } from "../kit/parts";
import { type Opening, T } from "../kit/templates";
import type { Pt } from "../lib/geo";
import {
  CAVEA,
  CAVEA_BACK,
  CAVEA_OUT,
  CAVEA_TOP,
  CELL,
  COURT,
  EAVES,
  ellipseNormal,
  ellipsePoint,
  ellipseTangent,
  GATE_WIDTH,
  GATES,
  halfGap,
  LUDUS_A,
  LUDUS_B,
  OUTER,
  PALI,
  PARAPET,
  PORTICO,
  SAND,
  STAIR_GAP,
  STAIR_WIDTH,
  STAIRS,
  STOREY,
  speedAt,
} from "./ludusPlan";

/** Points along the arena's edge from t0 to t1. */
function arcPath(t0: number, t1: number): Pt[] {
  const n = Math.max(2, Math.ceil(((t1 - t0) / (Math.PI * 2)) * 160));
  return Array.from({ length: n + 1 }, (_, i) =>
    ellipsePoint(t0 + ((t1 - t0) * i) / n),
  );
}

/**
 * A wall across the section at t: the shape of `section` ([offset, height]
 * points, closed back along the ground), `depth` thick along the curve.
 * Closes the open ends of the swept seating at the gates and stairs.
 */
function cap(
  b: Builder,
  mat: MaterialKey,
  t: number,
  section: readonly Pt[],
  depth = 0.5,
) {
  const s = new Shape();
  s.moveTo(section[0][0], section[0][1]);
  for (const [o, y] of section.slice(1)) s.lineTo(o, y);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(
    0,
    0,
    -depth / 2,
  );
  // Merged with the kit's parts, which carry no texture coordinates.
  g.deleteAttribute("uv");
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
  b.add(mat, g);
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

/** The arena, its wall, the seats, the parapet and the stairs up. */
function cavea(b: Builder) {
  b.add("sand", T.disc(64), 0, SAND, 0, 0, LUDUS_A + 0.3, 1, LUDUS_B + 0.3);
  for (const [x, z] of PALI) b.cyl("dark", x, SAND, z, 0.14, 1.9, 8);

  // The seats, broken at the two gates.
  const hg = GATES.map((t) => halfGap(t, GATE_WIDTH));
  const seats: [number, number][] = [
    [hg[0], Math.PI - hg[1]],
    [Math.PI + hg[1], Math.PI * 2 - hg[0]],
  ];
  for (const [t0, t1] of seats) {
    b.sweep("travertine", arcPath(t0, t1), false, CAVEA);
    cap(b, "travertine", t0, CAVEA);
    cap(b, "travertine", t1, CAVEA);
  }

  // The parapet round the top, broken at the gates and the stairs' heads.
  const PARAPET_SECTION: Pt[] = [
    [CAVEA_BACK, CAVEA_TOP],
    [CAVEA_BACK, CAVEA_TOP + PARAPET],
    [CAVEA_OUT, CAVEA_TOP + PARAPET],
    [CAVEA_OUT, CAVEA_TOP],
  ];
  const hs = STAIRS.map((t) => halfGap(t, STAIR_GAP, CAVEA_BACK));
  const top = STAIRS.map((t) => (t + Math.PI * 2) % (Math.PI * 2));
  const breaks: [number, number][] = [
    [hg[0], top[0] - hs[0]],
    [top[0] + hs[0], Math.PI - hg[1]],
    [Math.PI + hg[1], top[1] - hs[1]],
    [top[1] + hs[1], Math.PI * 2 - hg[0]],
  ];
  for (const [t0, t1] of breaks) {
    b.sweep("travertine", arcPath(t0, t1), false, PARAPET_SECTION);
    cap(b, "travertine", t0, PARAPET_SECTION, 0.3);
    cap(b, "travertine", t1, PARAPET_SECTION, 0.3);
  }

  // At each head, a landing against the outer wall, and a flight down
  // along it to the courtyard.
  const steps = Math.ceil(CAVEA_TOP / 0.4);
  const rise = CAVEA_TOP / steps;
  const tread = 0.42;
  const o0 = CAVEA_OUT;
  const o1 = CAVEA_OUT + STAIR_WIDTH;
  const om = (o0 + o1) / 2;
  for (const [k, t] of top.entries()) {
    bandBox(b, t - hs[k], t + hs[k], CAVEA_BACK, o1, 0, CAVEA_TOP);
    let at = t + hs[k];
    for (let j = 0; j < steps - 1; j++) {
      const dt = tread / speedAt(at, om);
      bandBox(b, at, at + dt, o0, o1, 0, CAVEA_TOP - (j + 1) * rise);
      at += dt;
    }
  }
}

/** A fountain basin filling a corner of the courtyard, a triangle in plan. */
function fountain(b: Builder, sx: number, sz: number) {
  const inset = 1.5;
  const ax = sx * (COURT.x - inset);
  const az = sz * (COURT.z - inset);
  const pts: Pt[] = [
    [ax, az],
    [ax - sx * 15, az],
    [ax, az - sz * 11],
  ];
  for (let i = 0; i < 3; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[(i + 1) % 3];
    b.box(
      "marble",
      (x0 + x1) / 2,
      0,
      (z0 + z1) / 2,
      Math.hypot(x1 - x0, z1 - z0) + 0.4,
      0.7,
      0.4,
      Math.atan2(z1 - z0, x1 - x0),
    );
  }
  // ShapeGeometry lies in x, y: turned flat, its y becomes -z.
  const s = new Shape(pts.map(([x, z]) => new Vector2(x, -z)));
  const g = new ShapeGeometry(s).rotateX(-Math.PI / 2).toNonIndexed();
  g.deleteAttribute("uv");
  b.add("water", g, 0, 0.5, 0);
  g.dispose();
}

type Run = {
  /** The cells' span along the run, and the portico's. */
  cells: [number, number];
  bays: number;
  portico: [number, number];
  columns: number[];
  /** A bay that is a way in from the street. */
  gate?: number;
  /** Bays at the ends with no door: they face the next range's cells. */
  blind?: (x: number) => boolean;
  /** Close both ends: the long ranges' ends are the building's corners. */
  ends?: boolean;
};

/**
 * One range of the school, in a frame along the courtyard's edge (z = 0),
 * +z outwards: the portico and gallery above it, and three floors of cells.
 */
function range(b: Builder, r: Run) {
  const [c0, c1] = r.cells;
  const len = c1 - c0;
  const mid = (c0 + c1) / 2;
  const bay = len / r.bays;
  const [p0, p1] = r.portico;
  const pm = (p0 + p1) / 2;
  const plen = p1 - p0;
  const [, g2, g3] = STOREY;
  const front = PORTICO + 0.3;
  const back = PORTICO + CELL - 0.4;

  // The portico, its gallery and the gallery's roof.
  for (const x of r.columns) {
    column(b, "travertine", x, 0, 0.35, g2 - 0.5, 0.3);
    column(b, "travertine", x, g2 + 1, 0.35, g3 - g2 - 1.4, 0.22);
  }
  b.box("travertine", pm, g2 - 0.5, PORTICO / 2, plen, 0.5, PORTICO + 0.1);
  b.box("travertine", pm, g2, 0.2, plen, 1, 0.3);
  b.box("travertine", pm, g3 - 0.4, PORTICO / 2, plen, 0.4, PORTICO + 0.1);
  b.box("roof", pm, g3, PORTICO / 2, plen, 0.12, PORTICO + 0.1);

  // Cells: a door each onto the portico, and partitions between.
  const doors: Opening[] = [];
  const upper: Opening[] = [];
  const windows: Opening[] = [];
  for (let k = 0; k < r.bays; k++) {
    const x = c0 + (k + 0.5) * bay - mid;
    windows.push({ x, w: 0.7, h: 1.1 });
    if (k === r.gate) {
      doors.push({ x, w: 3.4, h: 4.2 });
      continue;
    }
    if (r.blind?.(x + mid)) continue;
    doors.push({ x, w: 1.3, h: 2.6 });
    upper.push({ x, w: 1.1, h: 2.3 });
  }
  for (let k = 1; k < r.bays; k++) {
    b.box(
      "brick",
      c0 + k * bay,
      0,
      (front + back) / 2,
      0.4,
      g2 - 0.5,
      back - front - 0.7,
    );
  }
  // Front wall: doors below, doors onto the gallery, windows above.
  b.add("brick", T.arcade(len, g2, 0.6, doors), mid, 0, front);
  b.add("brick", T.arcade(len, g3 - g2, 0.6, upper), mid, g2, front);
  b.box("brick", mid, g3, front, len, 1.2, 0.6);
  b.add(
    "brick",
    T.arcade(len, EAVES - g3 - 1.2, 0.6, windows),
    mid,
    g3 + 1.2,
    front,
  );
  // Back wall, to the street: the gate below, windows on the upper floors.
  const gateway =
    r.gate === undefined
      ? []
      : [{ x: c0 + (r.gate + 0.5) * bay - mid, w: 3.4, h: 4.2 }];
  b.add("brick", T.arcade(len, g2, 0.8, gateway), mid, 0, back);
  for (const y of [g2, g3]) {
    b.box("brick", mid, y, back, len, 1.3, 0.8);
    b.add("brick", T.arcade(len, 2.7, 0.8, windows), mid, y + 1.3, back);
  }
  if (r.ends) {
    for (const x of [c0 + 0.4, c1 - 0.4]) {
      b.box("brick", x, 0, (front + back) / 2, 0.8, EAVES, back - front + 0.6);
    }
  }
  // Floors, and the tiled roof.
  const cz = (front + back) / 2;
  const cd = back - front + 0.6;
  b.box("travertine", mid, g2 - 0.5, cz, len, 0.5, cd);
  b.box("travertine", mid, g3 - 0.4, cz, len, 0.4, cd);
  b.box("travertine", mid, EAVES - 0.4, cz, len, 0.4, cd);
  gable(b, "roof", mid, EAVES, cz, cd + 0.8, len, 1.6, Math.PI / 2, "brick");
}

export function ludusMagnus(b: Builder) {
  b.box("paving", 0, 0, 0, 2 * OUTER.x + 2, 0.12, 2 * OUTER.z + 2);
  cavea(b);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) fountain(b, sx, sz);

  // The long ranges run the whole length, corners and all; the short ones
  // fit between them. The street gate is in the north range, and a second
  // in the west, towards the Colosseum.
  const longColumns = Array.from({ length: 24 }, (_, k) => -COURT.x + k * 4);
  const shortColumns = Array.from(
    { length: 16 },
    (_, k) => -COURT.z + ((k + 1) * 2 * COURT.z) / 17,
  );
  const long = (gate?: number): Run => ({
    cells: [-OUTER.x, OUTER.x],
    bays: 27,
    portico: [-COURT.x - PORTICO, COURT.x + PORTICO],
    columns: longColumns,
    gate,
    blind: (x) => Math.abs(x) > COURT.x + PORTICO,
    ends: true,
  });
  const short = (gate?: number): Run => ({
    cells: [-(COURT.z + PORTICO), COURT.z + PORTICO],
    bays: 19,
    portico: [-COURT.z, COURT.z],
    columns: shortColumns,
    gate,
  });
  b.at(0, 0, COURT.z, 0, () => range(b, long()));
  b.at(0, 0, -COURT.z, Math.PI, () => range(b, long(13)));
  b.at(COURT.x, 0, 0, -Math.PI / 2, () => range(b, short()));
  b.at(-COURT.x, 0, 0, Math.PI / 2, () => range(b, short(9)));
}
