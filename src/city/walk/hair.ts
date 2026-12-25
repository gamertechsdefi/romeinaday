/**
 * How Rome wore its hair under Constantine: men's combed forward over the
 * brow, curled, or gone from the top; women's drawn back to a knot at the
 * nape or bound with a plait round the head, and often covered. The character
 * files bring only a few modern cuts. The rest are grown here on the scalp of
 * the shortest: locks laid along it as a comb would leave them.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { bend, smooth } from "./shape";

/** Where a head is, and how big beside a grown one. */
export type Head = { at: Vector3; scale: number };

/** The middle of the skull, from the head bone. */
const MIDDLE = new Vector3(0, 0.11, -0.005);

const random = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

/* --------------------------------------------------- measuring a skull */

const AROUND = 48;
const UP = 24;
/** The directions of the grid, worked out once. */
const TURNS = Array.from({ length: AROUND }, (_, u) => {
  const ph = (u / AROUND) * Math.PI * 2;
  return [Math.sin(ph), Math.cos(ph)] as const;
});
const TILTS = Array.from({ length: UP + 1 }, (_, v) => {
  const th = (v / UP) * Math.PI;
  return [Math.sin(th), Math.cos(th)] as const;
});
/** Rows down from the top, and columns round, of a direction. */
const rowOf = (x: number, y: number, z: number) =>
  (Math.acos(y / (Math.sqrt(x * x + y * y + z * z) || 1)) / Math.PI) * UP;
const colOf = (x: number, z: number) =>
  (Math.atan2(x, z) / (Math.PI * 2)) * AROUND;

/**
 * How far a surface is from the middle of the skull in every direction, or 0
 * where there is none (below the hairline): found once on a grid of
 * directions, and read off between them.
 */
export const skullOf = (g: BufferGeometry, head: Head) =>
  reachOf(g, head.at.clone().addScaledVector(MIDDLE, head.scale), {
    scale: head.scale,
  });

/**
 * The same for any surface about a point: the nearest it comes in each
 * direction, or the farthest; what lies wholly below `low` is left out.
 */
export function reachOf(
  g: BufferGeometry,
  from: Vector3,
  { scale = 1, far = false, low = -0.13 },
) {
  const p = g.attributes.position;
  const index = g.index;
  const count = index?.count ?? p.count;
  // Every point as seen from the middle, and where it is on the grid.
  const at = new Float64Array(p.count * 3);
  const row = new Float64Array(p.count);
  const col = new Float64Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = (p.getX(i) - from.x) / scale;
    const y = (p.getY(i) - from.y) / scale;
    const z = (p.getZ(i) - from.z) / scale;
    at[i * 3] = x;
    at[i * 3 + 1] = y;
    at[i * 3 + 2] = z;
    if (y <= low) continue;
    row[i] = rowOf(x, y, z);
    col[i] = colOf(x, z);
  }
  const grid = new Float32Array(AROUND * (UP + 1)).fill(far ? 0 : 1e9);
  // Each triangle is met only by the directions near its own.
  for (let i = 0; i < count; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    const ay = at[a * 3 + 1];
    const by = at[b * 3 + 1];
    const cy = at[c * 3 + 1];
    if (ay <= low || by <= low || cy <= low) continue;
    const ax = at[a * 3];
    const az = at[a * 3 + 2];
    const bx = at[b * 3];
    const bz = at[b * 3 + 2];
    const cx = at[c * 3];
    const cz = at[c * 3 + 2];
    const ex = bx - ax;
    const ey = by - ay;
    const ez = bz - az;
    const fx = cx - ax;
    const fy = cy - ay;
    const fz = cz - az;
    const nx = ey * fz - ez * fy;
    const ny = ez * fx - ex * fz;
    const nz = ex * fy - ey * fx;
    const d = nx * ax + ny * ay + nz * az;
    const nn = nx * nx + ny * ny + nz * nz;
    const top = Math.min(row[a], row[b], row[c]);
    const foot = Math.max(row[a], row[b], row[c]);
    const v0 = Math.max(0, Math.floor(top - 0.6));
    const v1 = Math.min(UP, Math.ceil(foot + 0.6));
    // Round the head likewise, but for those over the top or the bottom.
    const mid = colOf(ax + bx + cx, az + bz + cz);
    const aside = (u: number) =>
      Math.min(Math.abs(u - mid), AROUND - Math.abs(u - mid));
    const reach = Math.max(aside(col[a]), aside(col[b]), aside(col[c]));
    const all = reach > AROUND / 5 || v0 === 0 || v1 === UP;
    const u0 = all ? 0 : Math.floor(mid - reach - 0.6);
    const u1 = all ? AROUND - 1 : Math.ceil(mid + reach + 0.6);
    for (let v = v0; v <= v1; v++) {
      const [flat, dy] = TILTS[v];
      for (let w = u0; w <= u1; w++) {
        const u = (w + AROUND) % AROUND;
        const dx = flat * TURNS[u][0];
        const dz = flat * TURNS[u][1];
        const across = nx * dx + ny * dy + nz * dz;
        if (Math.abs(across) < 1e-12) continue;
        const r = d / across;
        const held = grid[v * AROUND + u];
        if (r <= 0 || (far ? r <= held : r >= held)) continue;
        const qx = dx * r - ax;
        const qy = dy * r - ay;
        const qz = dz * r - az;
        // Inside the triangle, by its two sides.
        const s =
          ((qy * fz - qz * fy) * nx +
            (qz * fx - qx * fz) * ny +
            (qx * fy - qy * fx) * nz) /
          nn;
        const t =
          ((ey * qz - ez * qy) * nx +
            (ez * qx - ex * qz) * ny +
            (ex * qy - ey * qx) * nz) /
          nn;
        if (s < -0.02 || t < -0.02 || s + t > 1.02) continue;
        grid[v * AROUND + u] = r;
      }
    }
  }
  return (d: Vector3) => {
    const v = (Math.acos(Math.max(-1, Math.min(1, d.y))) / Math.PI) * UP;
    const u = (Math.atan2(d.x, d.z) / (Math.PI * 2) + 1) * AROUND;
    const v0 = Math.min(UP - 1, Math.floor(v));
    const u0 = Math.floor(u);
    let sum = 0;
    let weight = 0;
    for (let c = 0; c < 4; c++) {
      const i = c >> 1;
      const j = c & 1;
      const r = grid[(v0 + i) * AROUND + ((u0 + j) % AROUND)];
      if (r > 1e8 || r === 0) continue;
      const w = Math.abs(1 - i - (v - v0)) * Math.abs(1 - j - (u - u0)) + 1e-6;
      sum += r * w;
      weight += w;
    }
    // Off the edge when most of what is near has nothing there.
    return weight < 0.45 ? 0 : sum / weight;
  };
}
type Skull = ReturnType<typeof skullOf>;

/** Hair cut for one head, moved to lie as closely on another. */
export function refit(
  g: BufferGeometry,
  was: Head,
  on: Skull,
  to: Head,
  now: Skull,
) {
  const d = new Vector3();
  return bend(g, (p) => {
    d.copy(p).sub(was.at).divideScalar(was.scale).sub(MIDDLE);
    const r = d.length();
    d.divideScalar(r || 1);
    const a = on(d);
    const b = now(d);
    const k = a && b ? r + (b - a) : r;
    p.copy(d).multiplyScalar(k).add(MIDDLE).multiplyScalar(to.scale).add(to.at);
    return true;
  });
}

/* ------------------------------------------------------------- pieces */

/** The separate pieces of a mesh, largest first. */
export function pieces(g: BufferGeometry) {
  const p = g.attributes.position;
  const parent = Array.from({ length: p.count }, (_, i) => i);
  const root = (i: number) => {
    let k = i;
    while (parent[k] !== k) {
      parent[k] = parent[parent[k]];
      k = parent[k];
    }
    return k;
  };
  // Points at one place, to a tenth of a millimetre, are one.
  const seen = new Map<number, number>();
  const cell = (v: number) => Math.round(v * 1e4) + 32768;
  for (let i = 0; i < p.count; i++) {
    const key =
      (cell(p.getX(i)) * 65536 + cell(p.getY(i))) * 65536 + cell(p.getZ(i));
    const j = seen.get(key);
    if (j === undefined) seen.set(key, i);
    else parent[root(i)] = root(j);
  }
  const index = g.index;
  if (!index) return [];
  for (let i = 0; i < index.count; i += 3) {
    parent[root(index.getX(i))] = root(index.getX(i + 1));
    parent[root(index.getX(i + 1))] = root(index.getX(i + 2));
  }
  const out = new Map<number, number[]>();
  for (let i = 0; i < index.count; i++) {
    const r = root(index.getX(i));
    const list = out.get(r);
    if (list) list.push(index.getX(i));
    else out.set(r, [index.getX(i)]);
  }
  return [...out.values()].sort((a, b) => b.length - a.length);
}

/** Points, light, texture places and triangles, being gathered. */
type Pile = {
  p: number[];
  n: number[];
  c: number[];
  uv: number[];
  t: number[];
};
const pile = (): Pile => ({ p: [], n: [], c: [], uv: [], t: [] });

/**
 * Some of a mesh's triangles, put on the pile; moved by `to`, and their
 * normals turned by `turn`, if given.
 */
function heap(
  into: Pile,
  g: BufferGeometry,
  list: number[],
  shade: number,
  to?: (p: Vector3) => void,
  turn?: (n: Vector3) => void,
) {
  const { position, normal, uv } = g.attributes;
  const at = new Map<number, number>();
  const v = new Vector3();
  for (const i of list) {
    let k = at.get(i);
    if (k === undefined) {
      k = into.p.length / 3;
      at.set(i, k);
      v.fromBufferAttribute(position, i);
      to?.(v);
      into.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i);
      turn?.(v);
      into.n.push(v.x, v.y, v.z);
      into.c.push(shade, shade, shade);
      into.uv.push(uv.getX(i), uv.getY(i));
    }
    into.t.push(k);
  }
}

function made(from: Pile) {
  const g = new BufferGeometry();
  const set = (name: string, a: number[], size: number) =>
    g.setAttribute(name, new BufferAttribute(new Float32Array(a), size));
  set("position", from.p, 3);
  set("normal", from.n, 3);
  set("color", from.c, 3);
  set("uv", from.uv, 2);
  g.setIndex(from.t);
  return g;
}

/**
 * Normals for the points from `first` on, worked out from their triangles.
 * Those of a sheet lying about a middle are first all turned to face out.
 */
function shape(into: Pile, first: number, corner: number, about?: Vector3) {
  const n = into.n;
  for (let i = first * 3; i < into.p.length; i++) n[i] = 0;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  for (let i = corner; i < into.t.length; i += 3) {
    const [i0, i1, i2] = into.t.slice(i, i + 3);
    a.fromArray(into.p, i0 * 3);
    b.fromArray(into.p, i1 * 3).sub(a);
    c.fromArray(into.p, i2 * 3).sub(a);
    b.cross(c);
    if (about && a.sub(about).dot(b) < 0) {
      b.negate();
      into.t[i + 1] = i2;
      into.t[i + 2] = i1;
    }
    for (const k of [i0, i1, i2]) {
      n[k * 3] += b.x;
      n[k * 3 + 1] += b.y;
      n[k * 3 + 2] += b.z;
    }
  }
  for (let i = first; i < into.p.length / 3; i++) {
    a.fromArray(n, i * 3);
    // Folded flat upon itself, it has no side: facing out will do.
    if (about && a.lengthSq() < 1e-14) a.fromArray(into.p, i * 3).sub(about);
    a.normalize().toArray(n, i * 3);
  }
}

/* -------------------------------------------------------------- locks */

type Cut = {
  /** How many locks would cover the whole round of the head. */
  locks: number;
  long: number;
  /** Half a lock's width. */
  wide: number;
  /** How far they stand off the scalp. */
  lift: number;
  /** How far they stray from the comb's way, and turn along their length. */
  stray: number;
  curl: number;
  /** Where on the head hair grows. */
  grows?: (d: Vector3) => boolean;
  /** Which way the comb went at a place; away from the crown if unsaid. */
  comb?: (d: Vector3) => Vector3;
};

/** The crown, whence hair falls all ways. */
const CROWN = new Vector3(0, 0.86, -0.5).normalize();
const ROWS = 4;

/** Locks grown over a scalp, which is kept beneath them, in shadow. */
export function grow(
  scalp: BufferGeometry,
  head: Head,
  cut: Cut,
  /** Ends in a knot made from these buns. */
  buns?: BufferGeometry | null,
  seed = 7,
) {
  const skull = skullOf(scalp, head);
  const next = random(seed);
  const out = pile();
  const d = new Vector3();
  // The scalp itself.
  const kept: number[] = [];
  const { index } = scalp;
  const pos = scalp.attributes.position;
  const local = (p: Vector3) =>
    p.sub(head.at).divideScalar(head.scale).sub(MIDDLE);
  for (let i = 0; index && i < index.count; i += 3) {
    const t = [0, 1, 2].map((k) => index.getX(i + k));
    d.set(0, 0, 0);
    for (const k of t) d.add(local(new Vector3().fromBufferAttribute(pos, k)));
    if (!cut.grows || cut.grows(d.normalize())) kept.push(...t);
  }
  heap(out, scalp, kept, 0.6);

  const first = out.p.length / 3;
  const corner = out.t.length;
  const way = new Vector3();
  const side = new Vector3();
  const at = new Vector3();
  const go = new Vector3();
  const v = new Vector3();
  for (let i = 0; i < cut.locks; i++) {
    // Spread evenly over a ball.
    const y = 1 - (2 * (i + 0.5)) / cut.locks;
    const around = i * 2.39996 + next() * 0.25;
    const flat = Math.sqrt(1 - y * y);
    d.set(Math.sin(around) * flat, y, Math.cos(around) * flat);
    let r = skull(d);
    if (!r || (cut.grows && !cut.grows(d))) continue;
    const turn = (next() + next() - 1) * cut.stray;
    const curl = cut.curl * (next() < 0.5 ? -1 : 1) * (0.7 + 0.6 * next());
    const long = cut.long * (0.8 + 0.4 * next());
    const lift = cut.lift * (0.6 + 0.8 * next());
    const wide = cut.wide * (0.8 + 0.4 * next());
    const shade = 0.8 + 0.35 * next();
    const strand = next() * 20;
    const k0 = out.p.length / 3;
    at.copy(d);
    for (let q = 0; q <= ROWS; q++) {
      const t = q / ROWS;
      if (cut.comb) way.copy(cut.comb(at));
      else way.copy(at).multiplyScalar(CROWN.dot(at)).sub(CROWN);
      way.addScaledVector(at, -way.dot(at)).normalize();
      way.applyAxisAngle(at, turn + curl * (t - 0.2));
      side.crossVectors(way, at);
      r = skull(at) || r;
      // Rising from the root, and lying down again to a point.
      const high = r + lift * (0.25 + Math.sin(t * Math.PI * 0.85));
      const w = wide * (0.55 + 0.75 * Math.sin((0.16 + t * 0.8) * Math.PI));
      for (const s of [-1, 0, 1]) {
        v.copy(at)
          .multiplyScalar(high + (s === 0 ? lift * 0.45 + 0.0015 : -0.002))
          .addScaledVector(side, s * w * (q === ROWS ? 0.12 : 1))
          .add(MIDDLE)
          .multiplyScalar(head.scale)
          .add(head.at);
        out.p.push(v.x, v.y, v.z);
        const c = shade * (s === 0 ? 1.08 : 0.72) * (0.72 + 0.36 * t);
        out.c.push(c, c, c);
        out.uv.push(strand + (s + 1) / 2, t);
      }
      // Over the forehead it stops short of
      // the eyes, and hardly grows on the neck below the ears.
      const off = !skull(at);
      const short = off && at.z > -0.6 ? (at.y < -0.3 ? 0.1 : 0.42) : 1;
      go.copy(way).multiplyScalar((long * short) / ROWS / r);
      at.add(go).normalize();
    }
    for (let q = 0; q < ROWS; q++)
      for (const s of [0, 1]) {
        const a = k0 + q * 3 + s;
        out.t.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
  }
  shape(
    out,
    first,
    corner,
    MIDDLE.clone().multiplyScalar(head.scale).add(head.at),
  );
  if (buns) knot(out, buns, head, pieces(buns), 0.8);
  return made(out);
}

const down = new Vector3();
/** The men's cuts that are grown, not brought. */
export const CUTS: Record<string, Cut> = {
  /** Combed forward from the crown into a fringe: the emperor's own. */
  Hair_Forward: {
    locks: 330,
    long: 0.058,
    wide: 0.0105,
    lift: 0.006,
    stray: 0.45,
    curl: 0.5,
  },
  Hair_Curls: {
    locks: 380,
    long: 0.05,
    wide: 0.0085,
    lift: 0.0125,
    stray: 3.1,
    curl: 2.6,
  },
  /** Left to grow over the ears and neck, as philosophers did. */
  Hair_Shaggy: {
    locks: 340,
    long: 0.095,
    wide: 0.0125,
    lift: 0.0115,
    stray: 0.5,
    curl: 0.7,
    // Pushed back from the face to either side.
    comb: (d) =>
      down
        .copy(d)
        .multiplyScalar(CROWN.dot(d))
        .sub(CROWN)
        .setX(d.x * 1.2 + (d.x < 0 ? -0.9 : 0.9) * smooth(0, 0.6, d.z)),
  },
  /** Gone from the top. */
  Hair_Receding: {
    locks: 330,
    long: 0.04,
    wide: 0.0095,
    lift: 0.005,
    stray: 0.6,
    curl: 0.6,
    grows: (d) => d.y < 0.5 - 0.42 * d.z - 0.25 * Math.abs(d.x),
  },
  /** A woman's or a girl's, parted in the middle and waved back. */
  Hair_Waves: {
    locks: 400,
    long: 0.075,
    wide: 0.011,
    lift: 0.0075,
    stray: 0.25,
    curl: 0.8,
    comb: (d) =>
      down.set(
        d.x < 0 ? -0.8 : 0.8,
        -0.45 - 0.2 * d.y,
        -0.95 + 0.5 * smooth(0, 0.35, 0.35 - Math.abs(d.x)),
      ),
  },
};

/* ------------------------------------------------------- bound up hair */

/** One of the side buns, brought round to the nape. */
function knot(
  out: Pile,
  buns: BufferGeometry,
  head: Head,
  all: number[][],
  shade: number,
) {
  const p = new Vector3();
  const mid = new Vector3();
  const bun = all.find((list) => {
    mid.set(0, 0, 0);
    for (const i of list)
      mid.add(p.fromBufferAttribute(buns.attributes.position, i));
    mid.divideScalar(list.length);
    return (mid.x - head.at.x) / head.scale > 0.07;
  });
  const nape = new Vector3(0, 0.068, -0.122)
    .multiplyScalar(head.scale)
    .add(head.at);
  if (bun)
    heap(
      out,
      buns,
      bun,
      shade,
      (v) => {
        v.sub(mid);
        v.set(v.z * 1.02, v.y * 0.92, -v.x * 0.9).add(nape);
      },
      (n) => n.set(n.z, n.y, -n.x),
    );
}

/**
 * The women's bound-up hair from the character files, without the loose
 * strands and side buns it comes with: `knot` ties it at the nape, `plait`
 * carries a plait round the head.
 */
export function bound(
  buns: BufferGeometry,
  head: Head,
  style: "plain" | "knot" | "plait",
) {
  const all = pieces(buns);
  const out = pile();
  heap(out, buns, all[0], 1);
  if (style === "knot") knot(out, buns, head, all, 0.85);
  if (style === "plait") {
    const cap = new BufferGeometry();
    cap.setAttribute("position", buns.attributes.position);
    cap.setIndex(all[0]);
    const skull = skullOf(cap, head);
    const first = out.p.length / 3;
    const corner = out.t.length;
    const LONG = 78;
    const SIDES = 5;
    const d = new Vector3();
    const v = new Vector3();
    const line = (a: number, strand: number) => {
      const t = a * 9 + (strand * Math.PI * 2) / 3;
      const c = Math.cos(a);
      d.set(
        Math.sin(a),
        0.72 + 0.12 * c + Math.sin(t) * 0.12,
        c * 0.94 - 0.05,
      ).normalize();
      const r = skull(d) || 0.1;
      return v
        .copy(d)
        .multiplyScalar(r + 0.005 + Math.sin(2 * t) * 0.005)
        .clone();
    };
    const [go, side, rise] = [new Vector3(), new Vector3(), new Vector3()];
    for (let s = 0; s < 3; s++) {
      const k0 = out.p.length / 3;
      for (let i = 0; i <= LONG; i++) {
        const a = (i / LONG) * Math.PI * 2;
        const p = line(a, s);
        go.copy(line(a + 0.02, s))
          .sub(p)
          .normalize();
        rise.copy(p).normalize();
        side.crossVectors(go, rise).normalize();
        for (let q = 0; q <= SIDES; q++) {
          const w = (q / SIDES) * Math.PI * 2;
          v.copy(p)
            .addScaledVector(side, Math.cos(w) * 0.0125)
            .addScaledVector(rise, Math.sin(w) * 0.0095)
            .add(MIDDLE)
            .multiplyScalar(head.scale)
            .add(head.at);
          out.p.push(v.x, v.y, v.z);
          const c = 0.78 + 0.3 * Math.max(0, Math.sin(w));
          out.c.push(c, c, c);
          // A smooth part of the texture.
          out.uv.push(0.44 + (0.05 * q) / SIDES, 0.58 + 0.08 * ((i % 8) / 8));
        }
      }
      for (let i = 0; i < LONG; i++)
        for (let q = 0; q < SIDES; q++) {
          const a = k0 + i * (SIDES + 1) + q;
          const b = a + SIDES + 1;
          out.t.push(a, a + 1, b, a + 1, b + 1, b);
        }
    }
    shape(out, first, corner);
  }
  return made(out);
}

/** A beard let grow to the chest. */
export function longBeard(beard: BufferGeometry, head: Head) {
  return bend(beard, (p) => {
    const y = (p.y - head.at.y) / head.scale;
    const z = (p.z - head.at.z) / head.scale;
    const low = 0.012 - y;
    if (low <= 0) return false;
    const front = smooth(0.03, 0.08, z);
    p.y -= low * 1.15 * front * head.scale;
    p.x *= 1 - 0.2 * smooth(0, 0.06, low) * front;
    p.z -= low * 0.18 * front * head.scale;
    return true;
  });
}

/* ---------------------------------------------------------- the veil */

/**
 * The end of a woman's mantle drawn up over her head, as the married wore it
 * out of doors: open round the face, and tucked into the mantle at the neck.
 * It is coloured with the mantle's cloth (cloth.ts); `height` is hers.
 */
export function veil(
  head: Head,
  measure: { base: number; height: number },
  bones: { head: number; neck: number; chest: number },
) {
  const ACROSS = 36;
  const DOWN = 17;
  const out = pile();
  const fit: number[] = [];
  const index: number[] = [];
  const weight: number[] = [];
  for (let r = 0; r <= DOWN; r++) {
    const t = r / DOWN;
    // Over the top, then straight down to the shoulders.
    const dome = Math.min(1, t / 0.5);
    const fall = Math.max(0, (t - 0.5) / 0.5);
    const y = 0.105 + 0.145 * Math.cos((dome * Math.PI) / 2) - 0.2 * fall;
    const full = Math.sin((dome * Math.PI) / 2);
    const open = 1.32 * smooth(0.212, 0.13, y) - 0.75 * smooth(0.02, -0.09, y);
    for (let q = 0; q <= ACROSS; q++) {
      const s = (q / ACROSS) * 2 - 1;
      const a = Math.PI + s * (Math.PI - open);
      const c = Math.cos(a);
      const edge = smooth(0.8, 1, Math.abs(s));
      const fold =
        Math.sin(s * 13 + 0.8) * 0.55 + Math.sin(s * 23 + t * 3) * 0.45;
      const wide = 0.109 - 0.014 * fall;
      const deep = c > 0 ? 0.108 : 0.148 - 0.038 * fall;
      const k = full * (1 + 0.03 * edge) + fold * (0.012 + 0.05 * fall) * full;
      const x = Math.sin(a) * wide * k;
      const z = c * deep * k - 0.012;
      const px = head.at.x + x * head.scale;
      const py = head.at.y + (y + 0.006 * edge) * head.scale;
      const pz = head.at.z + z * head.scale;
      out.p.push(px, py, pz);
      const light = 0.95 + fold * (0.03 + 0.12 * fall);
      out.c.push(light, light, light);
      out.uv.push(0, 0);
      fit.push(
        px / measure.height,
        (py - measure.base) / measure.height,
        pz / measure.height,
        3 + 0.5 * Math.abs(s),
      );
      const loose = smooth(0.0, -0.09, y);
      index.push(bones.head, bones.neck, bones.chest, 0);
      weight.push(1 - loose, loose * 0.4, loose * 0.6, 0);
      if (r === DOWN || q === ACROSS) continue;
      const i0 = r * (ACROSS + 1) + q;
      const i1 = i0 + ACROSS + 1;
      out.t.push(i0, i1, i0 + 1, i0 + 1, i1, i1 + 1);
    }
  }
  shape(out, 0, 0);
  const g = made(out);
  g.setAttribute("aFit", new BufferAttribute(new Float32Array(fit), 4));
  g.setAttribute("skinIndex", new BufferAttribute(new Uint8Array(index), 4));
  g.setAttribute(
    "skinWeight",
    new BufferAttribute(new Float32Array(weight), 4),
  );
  return g;
}
