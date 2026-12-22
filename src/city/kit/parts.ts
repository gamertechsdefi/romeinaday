/**
 * The Roman architectural vocabulary, built from the builder's shapes:
 * columns, temples, porticoes, arcades, vaults and domes. Everything is in
 * the builder's current frame, standing on y unless said otherwise.
 */
import type { Pt } from "../lib/geo";
import { type Builder, type MaterialKey, pathFrames } from "./builder";
import { type Opening, T } from "./templates";

/** n evenly spaced values from a to b inclusive. */
export function spread(a: number, b: number, n: number) {
  if (n <= 1) return [(a + b) / 2];
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

/**
 * The `rot` that makes a part's front (local -z, as for temples) face the
 * direction `angle` (radians, from +x towards +z).
 */
export const facing = (angle: number) => angle + Math.PI / 2;
export const FACE = {
  north: facing(-Math.PI / 2),
  south: facing(Math.PI / 2),
  east: facing(0),
  west: facing(Math.PI),
};

export function column(
  b: Builder,
  mat: MaterialKey,
  x: number,
  y: number,
  z: number,
  h: number,
  r: number,
  shaft: MaterialKey = mat,
) {
  b.box(mat, x, y, z, r * 2.5, r * 0.5, r * 2.5);
  b.cyl(shaft, x, y + r * 0.5, z, r, h - r * 1.2, 10, 0.86);
  b.box(mat, x, y + h - r * 0.7, z, r * 2.6, r * 0.7, r * 2.6);
}

/** A row of n columns from (x0, z0) to (x1, z1), ends included. */
export function colonnade(
  b: Builder,
  mat: MaterialKey,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  h: number,
  r: number,
  n: number,
  shaft: MaterialKey = mat,
) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    column(b, mat, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, h, r, shaft);
  }
}

/** A pitched roof over w × d, ridge along z, with marble gable ends. */
export function gable(
  b: Builder,
  roof: MaterialKey,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  rise: number,
  rot = 0,
  ends: MaterialKey = "marble",
) {
  b.add(ends, T.prism(), x, y, z, rot, w, rise, d);
  b.add(roof, T.prism(), x, y + 0.08, z, rot, w + 0.8, rise + 0.3, d - 1.2);
}

export type TempleOpts = {
  /** Facade width and depth (front at local -z). */
  w: number;
  d: number;
  podium: number;
  colH: number;
  /** Columns across the front. */
  front: number;
  /** Columns all round, or only in a porch at the front. */
  peripteral?: boolean;
  /** Columns down each side, when peripteral. */
  side?: number;
  /** Rows of columns in the porch, when not peripteral. */
  rows?: number;
  mat?: MaterialKey;
  shaft?: MaterialKey;
  roof?: MaterialKey;
  cella?: MaterialKey;
  podiumMat?: MaterialKey;
  /** Columns on both short ends (Venus and Rome). */
  doubleFront?: boolean;
};

/** A Roman temple on its podium, front at local -z, centred on the origin. */
export function temple(b: Builder, o: TempleOpts) {
  const { w, d, podium, colH, front } = o;
  const mat = o.mat ?? "marble";
  const shaft = o.shaft ?? mat;
  const r = colH / 20;
  const ent = colH * 0.2;
  const inset = r * 1.8;
  const xs = spread(-w / 2 + inset, w / 2 - inset, front);
  const pitch = (w - 2 * inset) / Math.max(1, front - 1);

  b.box(o.podiumMat ?? "travertine", 0, 0, 0, w, podium, d);
  const steps = Math.min(8, Math.max(1, Math.round(podium / 0.6)));
  for (let s = 0; s < steps; s++) {
    const sh = (podium * (steps - s)) / steps;
    const width = o.doubleFront ? w : w * 0.75;
    b.box(mat, 0, 0, -d / 2 - (s + 0.5) * 0.8, width, sh, 0.8);
    if (o.doubleFront)
      b.box(mat, 0, 0, d / 2 + (s + 0.5) * 0.8, width, sh, 0.8);
  }

  const y = podium;
  const zFront = -d / 2 + inset;
  const zBack = d / 2 - inset;
  let cellaFront: number;
  let cellaBack = zBack;
  let cellaW = w - 2 * inset;

  if (o.peripteral) {
    const side = o.side ?? Math.max(3, Math.round((front * d) / w));
    const zs = spread(zFront, zBack, side);
    for (const x of xs) {
      column(b, mat, x, y, zFront, colH, r, shaft);
      column(b, mat, x, y, zBack, colH, r, shaft);
    }
    for (const z of zs.slice(1, -1)) {
      column(b, mat, -w / 2 + inset, y, z, colH, r, shaft);
      column(b, mat, w / 2 - inset, y, z, colH, r, shaft);
    }
    cellaFront = zFront + pitch * (o.doubleFront ? 1.5 : 2);
    cellaBack = o.doubleFront ? zBack - pitch * 1.5 : zBack - pitch;
    cellaW = w - 2 * inset - pitch * 1.6;
  } else {
    const rows = o.rows ?? 2;
    for (let k = 0; k < rows; k++) {
      for (const x of k === 0 ? xs : [xs[0], xs[xs.length - 1]]) {
        column(b, mat, x, y, zFront + k * pitch, colH, r, shaft);
      }
    }
    cellaFront = zFront + rows * pitch - pitch * 0.4;
    cellaBack = d / 2;
    cellaW = w;
  }

  b.box(
    o.cella ?? mat,
    0,
    y,
    (cellaFront + cellaBack) / 2,
    cellaW,
    colH,
    cellaBack - cellaFront,
  );
  b.box(mat, 0, y + colH, 0, w, ent, d);
  gable(b, o.roof ?? "roof", 0, y + colH + ent, 0, w + 0.6, d + 0.6, w * 0.17);
}

/** A round temple (Vesta): ring of columns round a drum, conical roof. */
export function tholos(
  b: Builder,
  o: {
    r: number;
    podium: number;
    colH: number;
    n: number;
    mat?: MaterialKey;
    roof?: MaterialKey;
  },
) {
  const mat = o.mat ?? "marble";
  const cr = o.colH / 20;
  b.cyl("travertine", 0, 0, 0, o.r + 1, o.podium, 24);
  for (let i = 0; i < o.n; i++) {
    const a = (i / o.n) * Math.PI * 2;
    column(b, mat, Math.cos(a) * o.r, o.podium, Math.sin(a) * o.r, o.colH, cr);
  }
  b.cyl(mat, 0, o.podium, 0, o.r * 0.68, o.colH, 24);
  b.cyl(mat, 0, o.podium + o.colH, 0, o.r + cr * 1.4, o.colH * 0.15, 24);
  b.add(
    o.roof ?? "bronze",
    T.cone(24),
    0,
    o.podium + o.colH * 1.15,
    0,
    0,
    o.r + cr * 1.6,
    o.r * 0.6,
    o.r + cr * 1.6,
  );
}

/**
 * A covered colonnade from (x0, z0) to (x1, z1): columns on that line, a back
 * wall `depth` away on the side `side` (+1: along the normal (uz, -ux)), and a
 * lean-to roof between them.
 */
export function portico(
  b: Builder,
  o: {
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    depth: number;
    h: number;
    side?: 1 | -1;
    mat?: MaterialKey;
    wall?: MaterialKey;
    roof?: MaterialKey;
    spacing?: number;
    shaft?: MaterialKey;
  },
) {
  const mat = o.mat ?? "marble";
  const len = Math.hypot(o.x1 - o.x0, o.z1 - o.z0);
  if (len < 1) return;
  const ux = (o.x1 - o.x0) / len;
  const uz = (o.z1 - o.z0) / len;
  const side = o.side ?? 1;
  const nx = uz * side;
  const nz = -ux * side;
  const rot = Math.atan2(uz, ux);
  const r = o.h / 20;
  const n = Math.max(2, Math.round(len / (o.spacing ?? o.h * 0.45)) + 1);
  colonnade(b, mat, o.x0, o.z0, o.x1, o.z1, 0, o.h, r, n, o.shaft);
  const mx = (o.x0 + o.x1) / 2;
  const mz = (o.z0 + o.z1) / 2;
  // Back wall.
  b.box(
    o.wall ?? "stucco",
    mx + nx * o.depth,
    0,
    mz + nz * o.depth,
    len,
    o.h * 1.15,
    1.2,
    rot,
  );
  // Architrave and roof.
  b.box(mat, mx, o.h, mz, len, o.h * 0.12, r * 2.6, rot);
  b.box(
    o.roof ?? "roof",
    mx + (nx * o.depth) / 2,
    o.h * 1.1,
    mz + (nz * o.depth) / 2,
    len + 0.5,
    0.6,
    o.depth + 1.2,
    rot,
  );
}

/** Porticoes round all four sides of a w × d court, facing in. */
export function quadriporticus(
  b: Builder,
  o: {
    w: number;
    d: number;
    depth: number;
    h: number;
    floor?: MaterialKey;
    mat?: MaterialKey;
    wall?: MaterialKey;
    roof?: MaterialKey;
    shaft?: MaterialKey;
    /** Leave this side open: "front" is local -z. */
    open?: "front";
  },
) {
  const hw = o.w / 2 - o.depth;
  const hd = o.d / 2 - o.depth;
  const common = {
    depth: o.depth,
    h: o.h,
    mat: o.mat,
    wall: o.wall,
    roof: o.roof,
    shaft: o.shaft,
  };
  // Going round in this order, side +1 puts each back wall on the outside.
  portico(b, { ...common, x0: hw, z0: hd, x1: -hw, z1: hd });
  portico(b, { ...common, x0: -hw, z0: hd, x1: -hw, z1: -hd });
  if (o.open !== "front") {
    portico(b, { ...common, x0: -hw, z0: -hd, x1: hw, z1: -hd });
  }
  portico(b, { ...common, x0: hw, z0: -hd, x1: hw, z1: hd });
  if (o.floor) b.box(o.floor, 0, 0, 0, o.w - 2, 0.25, o.d - 2);
}

/** A basilica: tall nave with clerestory, lower aisles, colonnaded front. */
export function basilica(
  b: Builder,
  o: {
    w: number;
    d: number;
    h: number;
    mat?: MaterialKey;
    roof?: MaterialKey;
    frontColumns?: number;
  },
) {
  const mat = o.mat ?? "marble";
  b.box(mat, 0, 0, 0, o.w, o.h * 0.62, o.d);
  b.box(mat, 0, 0, 0, o.w - 2, o.h, o.d * 0.5);
  gable(
    b,
    o.roof ?? "roof",
    0,
    o.h,
    0,
    o.d * 0.5 + 1,
    o.w - 1,
    o.d * 0.08,
    Math.PI / 2,
  );
  b.box(o.roof ?? "roof", 0, o.h * 0.62, 0, o.w + 0.6, 0.5, o.d + 0.6);
  if (o.frontColumns) {
    const ch = o.h * 0.5;
    colonnade(
      b,
      mat,
      -o.w / 2 + 2,
      -o.d / 2 - 3,
      o.w / 2 - 2,
      -o.d / 2 - 3,
      0,
      ch,
      ch / 20,
      o.frontColumns,
    );
    b.box(mat, 0, ch, -o.d / 2 - 1.5, o.w, ch * 0.15, 4);
  }
}

/**
 * A triumphal arch: one or three passages, an attic on top. Passages run
 * along local z.
 */
export function triumphalArch(
  b: Builder,
  o: { w: number; h: number; d: number; triple?: boolean; mat?: MaterialKey },
) {
  const mat = o.mat ?? "marble";
  const body = o.h * 0.72;
  const main = o.triple ? o.w * 0.28 : o.w * 0.45;
  const openings: Opening[] = [{ x: 0, w: main, h: body * 0.82 }];
  if (o.triple) {
    const side = o.w * 0.13;
    openings.push(
      { x: -o.w * 0.33, w: side, h: body * 0.55 },
      { x: o.w * 0.33, w: side, h: body * 0.55 },
    );
  }
  b.add(mat, T.arcade(o.w, body, o.d, openings));
  b.box(mat, 0, body, 0, o.w + 0.6, o.h * 0.04, o.d + 0.6);
  b.box(mat, 0, body + o.h * 0.04, 0, o.w * 0.96, o.h * 0.24, o.d * 0.9);
  // Free-standing columns on both faces.
  const xs = o.triple
    ? [-o.w * 0.45, -o.w * 0.2, o.w * 0.2, o.w * 0.45]
    : [-o.w * 0.36, o.w * 0.36];
  for (const z of [-o.d / 2 - 0.8, o.d / 2 + 0.8]) {
    for (const x of xs) column(b, mat, x, 0, z, body, body / 22);
  }
  b.box("gilt", 0, o.h, 0, o.w * 0.3, o.h * 0.12, o.d * 0.4);
}

type Storey = { h: number; openW: number; openH: number };

/**
 * Arcaded facade along a path, offset outwards by `offset`: storeys of arches
 * with engaged columns between bays, and an optional solid attic. Bays are
 * spaced evenly by length (closed paths) or every `spacing` metres.
 */
export function arcadeAlong(
  b: Builder,
  o: {
    path: readonly Pt[];
    closed: boolean;
    offset: number;
    ref?: (x: number, z: number) => Pt;
    bays?: number;
    spacing?: number;
    depth: number;
    storeys: Storey[];
    attic?: number;
    mat?: MaterialKey;
    columns?: boolean;
  },
) {
  const mat = o.mat ?? "travertine";
  const ref = o.ref ?? (() => [0, 0] as const);
  const frames = pathFrames(o.path, o.closed, ref);
  const pts = frames.map(
    (f) => [f.x + f.nx * o.offset, f.z + f.nz * o.offset] as const,
  );
  if (o.closed) pts.push(pts[0]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(
      cum[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]),
    );
  }
  const total = cum[cum.length - 1];
  const n = o.bays ?? Math.max(1, Math.round(total / (o.spacing ?? 6)));
  const width = total / n;

  const pointAt = (s: number) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [
      pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t,
      pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t,
    ] as const;
  };

  for (let k = 0; k < n; k++) {
    const [ax, az] = pointAt(k * width);
    const [bx, bz] = pointAt((k + 1) * width);
    const cx = (ax + bx) / 2;
    const cz = (az + bz) / 2;
    const rot = Math.atan2(bz - az, bx - ax);
    const w = Math.hypot(bx - ax, bz - az) + 0.05;
    let y = 0;
    for (const s of o.storeys) {
      const ow = Math.min(s.openW, w * 0.75);
      b.add(
        mat,
        T.arcade(Math.round(w * 20) / 20, s.h, o.depth, [
          { x: 0, w: ow, h: s.openH },
        ]),
        cx,
        y,
        cz,
        rot,
      );
      // Cornice.
      b.box(mat, cx, y + s.h - 0.5, cz, w, 0.6, o.depth + 0.8, rot);
      if (o.columns) {
        // Engaged half-column on the outer face, at the bay's start.
        let nx = -(bz - az) / w;
        let nz = (bx - ax) / w;
        const [rx, rz] = ref(ax, az);
        if (nx * (ax - rx) + nz * (az - rz) < 0) {
          nx = -nx;
          nz = -nz;
        }
        const off = o.depth / 2 + 0.1;
        b.cyl(mat, ax + nx * off, y, az + nz * off, 0.42, s.h - 0.6, 8);
      }
      y += s.h;
    }
    if (o.attic) {
      b.box(mat, cx, y, cz, w, o.attic, o.depth, rot);
      b.box(mat, cx, y + o.attic - 0.6, cz, w, 0.7, o.depth + 0.8, rot);
    }
  }
}

/** A hemispherical dome of radius r, its springing at y, squashed by `rise`. */
export function dome(
  b: Builder,
  mat: MaterialKey,
  x: number,
  y: number,
  z: number,
  r: number,
  rise = 1,
) {
  b.add(mat, T.dome(), x, y, z, 0, r, r * rise, r);
}

/** A barrel vault `len` long along local x, `span` wide, springing at y. */
export function vault(
  b: Builder,
  mat: MaterialKey,
  x: number,
  y: number,
  z: number,
  len: number,
  span: number,
  rot = 0,
) {
  b.add(mat, T.vault(), x, y, z, rot, len, span, span);
}

/** Points round an ellipse with semi-axes a (x) and b (z). */
export function ellipse(a: number, bz: number, n: number): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [Math.cos(t) * a, Math.sin(t) * bz] as const;
  });
}

/** Points round an arc of radius r from angle a0 to a1. */
export function arc(r: number, a0: number, a1: number, n: number): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = a0 + ((a1 - a0) * i) / n;
    return [Math.cos(t) * r, Math.sin(t) * r] as const;
  });
}

/** A few umbrella pines and cypresses, from a seeded rng. */
export function grove(
  b: Builder,
  rng: () => number,
  x: number,
  z: number,
  spreadR: number,
  n: number,
) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * spreadR;
    const tx = x + Math.cos(a) * d;
    const tz = z + Math.sin(a) * d;
    if (rng() < 0.5) {
      b.cyl("brick", tx, 0, tz, 0.5, 10, 5);
      b.add("foliage", T.dome(10), tx, 9, tz, i, 6, 3, 6);
    } else {
      b.add("foliage", T.cone(6), tx, 0, tz, 0, 1.7, 14, 1.7);
    }
  }
}
