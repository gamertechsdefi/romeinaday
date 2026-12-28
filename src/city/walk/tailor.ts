/**
 * Clothes cut to fit: tunic, belt and sleeves, made once for each body
 * out of its own shape in its rest pose (arms out to the sides). Folds are in
 * the cloth itself, gathered at the belt and deepening to the hem, with the
 * light they shut out painted into their hollows. Every point takes the bones
 * of the body nearest to it, so the clothes walk, sit and swing with it.
 */
import { BufferAttribute, BufferGeometry, type SkinnedMesh } from "three";

export type Sex = "male" | "female";

/** Bones the clothes hang from: the trunk and the tops of the legs. */
const TRUNK = /^(pelvis|spine_0[123]|clavicle_[lr]|thigh_[lr])$/;
const ARM = /^upperarm_[lr]$/;

/** Shares of the body's height. */
const HIP = 0.54;
/** Men are belted at the waist, women under the bust. */
const BELT: Record<Sex, number> = { male: 0.605, female: 0.7 };
/** To the knee, or to the ankles. */
const HEM: Record<Sex, number> = { male: 0.3, female: 0.07 };

/**
 * How much of the hem hangs from the hips rather than following the thighs:
 * enough to keep it from splitting between striding legs, little enough to
 * come forward over the knees when seated. A long skirt hangs from the hips
 * alone, and the legs shape it as it is drawn (cloth.ts).
 */
const HANG: Record<Sex, number> = { male: 0.35, female: 1 };
/**
 * The cloth is cut a little inside the hero's own trunk, which is not drawn
 * where it is covered (see `limbs`).
 */
const LEAN: Record<Sex, number> = { male: 0.92, female: 0.98 };
/** Between these heights nothing shows of a dressed body but its arms. */
const covered = (sex: Sex) => [HEM[sex] + 0.022, 0.8] as const;
/** How much the skirt widens below the hips, per share of height. */
const FLARE: Record<Sex, number> = { male: 0.42, female: 0.62 };

/** What a point belongs to, in the last of `aFit`; a sleeve adds 0..0.9 along it. */
export const PIECE = {
  tunic: 0,
  sleeve: 1,
  belt: 2,
  cloak: 3,
  brooch: 4.5,
} as const;

const BINS = 32;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Where a body's rest pose starts and how tall it is, in its own units. */
export type Measure = { base: number; height: number };

/**
 * `height` is that of someone with these shoulders and hips, if the body's
 * own would mislead: a child's head is large for the rest.
 */
export function tailor(body: SkinnedMesh, sex: Sex, height?: number) {
  const pos = body.geometry.attributes.position;
  const skinIndex = body.geometry.attributes.skinIndex;
  const skinWeight = body.geometry.attributes.skinWeight;
  const bones = body.skeleton.bones;
  const pelvis = bones.findIndex((b) => b.name === "pelvis");

  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < pos.count; i++) {
    minY = Math.min(minY, pos.getY(i));
    maxY = Math.max(maxY, pos.getY(i));
  }
  const H = height ?? maxY - minY;
  // The body in shares of its height, sorted into trunk and upper arms.
  const X = new Float32Array(pos.count);
  const Y = new Float32Array(pos.count);
  const Z = new Float32Array(pos.count);
  const trunk: number[] = [];
  const arms: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    X[i] = pos.getX(i) / H;
    Y[i] = (pos.getY(i) - minY) / H;
    Z[i] = pos.getZ(i) / H;
    let best = 0;
    let bone = -1;
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k);
      if (w > best) {
        best = w;
        bone = skinIndex.getComponent(i, k);
      }
    }
    if (bone < 0) continue;
    if (TRUNK.test(bones[bone].name)) trunk.push(i);
    else if (ARM.test(bones[bone].name)) arms.push(i);
  }
  let cx = 0;
  let cz = 0;
  for (const i of trunk) {
    cx += X[i] / trunk.length;
    cz += Z[i] / trunk.length;
  }

  /** How far out a set of points reaches in each direction round a centre. */
  const girth = (
    list: number[],
    A: Float32Array,
    B: Float32Array,
    a0: number,
    b0: number,
    keep: (i: number) => boolean,
  ) => {
    const r = new Array<number>(BINS).fill(0);
    for (const i of list) {
      if (!keep(i)) continue;
      const a = A[i] - a0;
      const b = B[i] - b0;
      const bin = Math.round((Math.atan2(a, b) / (Math.PI * 2) + 0.5) * BINS);
      const d = Math.hypot(a, b);
      for (const k of [bin - 1, bin, bin + 1]) {
        const j = (k + BINS) % BINS;
        r[j] = Math.max(r[j], d);
      }
    }
    for (let pass = 0; pass < 3; pass++)
      for (let j = 0; j < BINS; j++)
        if (r[j] === 0)
          r[j] = Math.max(r[(j + 1) % BINS], r[(j + BINS - 1) % BINS]);
    const even = r.map(
      (_, j) => (r[(j + BINS - 1) % BINS] + 2 * r[j] + r[(j + 1) % BINS]) / 4,
    );
    /** At any angle, -PI..PI from the front. */
    return (angle: number) => {
      const x = (angle / (Math.PI * 2) + 0.5) * BINS;
      const j = Math.floor(x);
      const f = smooth(0, 1, x - j);
      const p = even[((j % BINS) + BINS) % BINS];
      return p + (even[(((j + 1) % BINS) + BINS) % BINS] - p) * f;
    };
  };
  const levels = new Map<number, (angle: number) => number>();
  const trunkAt = (f: number) => {
    const key = Math.round(f * 200) / 200;
    let g = levels.get(key);
    if (!g) {
      g = girth(trunk, X, Z, cx, cz, (i) => Math.abs(Y[i] - key) < 0.025);
      levels.set(key, g);
    }
    return g;
  };

  const belt = BELT[sex];
  const hem = HEM[sex];

  /** Folds gathered at the belt: -1 in a hollow, 1 on a ridge. */
  const folds = (a: number, t: number) =>
    0.55 * Math.sin(9 * a + 1.3 + 0.6 * Math.sin(2 * a) + t * 0.5) +
    0.35 * Math.sin(15 * a + 0.4 - t * 0.9) +
    0.25 * Math.sin(5 * a + 2.1);

  /** The tunic's reach at a height and angle, and the light that finds it. */
  const tunicAt = (f: number, a: number): [number, number] => {
    const chest = trunkAt(0.74)(a);
    if (f >= belt) {
      // From the shoulders it hangs straight, and blouses over the belt.
      const body =
        f > 0.74
          ? trunkAt(Math.min(f, 0.81))(a)
          : Math.max(trunkAt(f)(a), chest * 0.92);
      const over = Math.exp(-(((f - belt - 0.028) / 0.022) ** 2));
      const tight = 1 - smooth(0, 0.016, f - belt);
      const k = folds(a, 0);
      const soft = 0.0022 + 0.004 * over;
      // Drawn in to the neck before and behind, lying along the shoulders.
      const drawn = 0.58 * (1 - Math.sin(a) ** 2 * 0.62);
      const neck =
        1 - drawn + drawn * Math.sqrt(1 - smooth(0.805, 0.848, f) ** 1.4);
      const lean = 1 - (1 - LEAN[sex]) * (1 - smooth(0.76, 0.81, f));
      const r = body * lean + 0.012 + 0.008 * over - 0.008 * tight + k * soft;
      return [
        r * neck,
        (1 - 0.3 * tight) * (1 + k * (0.05 + 0.08 * over)) * 0.97,
      ];
    }
    const t = (belt - f) / (belt - hem);
    const hips = trunkAt(HIP)(a);
    let r = trunkAt(Math.max(f, HIP))(a);
    // Below the hips the cloth hangs, flaring, and does not hug the legs.
    if (f < HIP) r = Math.max(r, hips * (1 + (HIP - f) * FLARE[sex]));
    const k = folds(a, t);
    const deep = 0.002 + (sex === "male" ? 0.013 : 0.016) * t ** 0.7;
    const under = 1 - smooth(0, 0.03, belt - f);
    return [
      r * (LEAN[sex] + (1 - LEAN[sex]) * smooth(0, 0.6, t)) +
        0.012 -
        0.004 * under +
        k * deep,
      (1 - 0.38 * under) * (1 + k * (0.1 + 0.14 * t)) * 0.94,
    ];
  };

  /* ------------------------------------------------------------ cutting */

  type Cut = { p: number[]; shade: number[]; piece: number[]; idx: number[] };
  const cut = (): Cut => ({ p: [], shade: [], piece: [], idx: [] });
  /** A sheet of rows × columns of points; `round` joins its two sides. */
  const sheet = (
    c: Cut,
    rows: number,
    cols: number,
    at: (
      r: number,
      c: number,
    ) => readonly [number, number, number, number, number],
  ) => {
    const first = c.shade.length;
    for (let r = 0; r <= rows; r++) {
      for (let q = 0; q <= cols; q++) {
        const [x, y, z, shade, piece] = at(r / rows, q / cols);
        c.p.push(x, y, z);
        c.shade.push(shade);
        c.piece.push(piece);
        if (r === rows || q === cols) continue;
        const a = first + r * (cols + 1) + q;
        const d = a + cols + 1;
        c.idx.push(a, d, a + 1, a + 1, d, d + 1);
      }
    }
  };

  /** Bones for each point, from the nearest of the body's own points. */
  const sew = (c: Cut, hangs: number, low: number) => {
    const n = c.shade.length;
    const position = new Float32Array(n * 3);
    const color = new Float32Array(n * 3);
    const fit = new Float32Array(n * 4);
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    // By height, so that only points near a height are looked through.
    const STEP = 0.02;
    const shelf = (list: number[]) => {
      const s: number[][] = Array.from({ length: 52 }, () => []);
      for (const i of list) s[Math.floor(Y[i] / STEP)].push(i);
      return s;
    };
    const body = shelf(trunk);
    const both = shelf([...trunk, ...arms]);
    for (let v = 0; v < n; v++) {
      const x = c.p[v * 3];
      const y = c.p[v * 3 + 1];
      const z = c.p[v * 3 + 2];
      const piece = c.piece[v];
      position.set([x * H, minY + y * H, z * H], v * 3);
      color.fill(c.shade[v], v * 3, v * 3 + 3);
      fit.set([x, y, z, piece], v * 4);

      const from = piece >= 1 && piece < 2 ? both : body;
      const near: [number, number][] = [];
      const s = Math.floor(y / STEP);
      for (let reach = 4; near.length < 6 && reach < 60; reach += 6) {
        near.length = 0;
        for (let k = Math.max(0, s - reach); k <= Math.min(51, s + reach); k++)
          for (const i of from[k]) {
            const d = Math.sqrt(
              (X[i] - x) ** 2 + (Y[i] - y) ** 2 + (Z[i] - z) ** 2,
            );
            if (near.length < 6) near.push([d, i]);
            else if (d < near[5][0]) near[5] = [d, i];
            else continue;
            near.sort((p, q) => p[0] - q[0]);
          }
      }
      const acc = new Map<number, number>();
      let total = 0;
      for (const [d, i] of near) {
        for (let q = 0; q < 4; q++) {
          const w = skinWeight.getComponent(i, q) / (d + 1e-4);
          if (w <= 0) continue;
          const bone = skinIndex.getComponent(i, q);
          acc.set(bone, (acc.get(bone) ?? 0) + w);
          total += w;
        }
      }
      // The skirt follows the legs only part way: the rest hangs from the hips.
      if (y < HIP && pelvis >= 0) {
        const far = (HIP - y) / (HIP - low);
        const h = Math.min(1, hangs < 1 ? far : far * 5) * hangs;
        for (const [b, w] of acc) acc.set(b, (w / total) * (1 - h));
        acc.set(pelvis, (acc.get(pelvis) ?? 0) + h);
      }
      const top = [...acc.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4);
      const sum = top.reduce((a, [, w]) => a + w, 0) || 1;
      top.forEach(([b, w], q) => {
        index[v * 4 + q] = b;
        weight[v * 4 + q] = w / sum;
      });
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    g.setAttribute("color", new BufferAttribute(color, 3));
    g.setAttribute("aFit", new BufferAttribute(fit, 4));
    g.setAttribute("skinIndex", new BufferAttribute(index, 4));
    g.setAttribute("skinWeight", new BufferAttribute(weight, 4));
    g.setIndex(c.idx);
    g.computeVertexNormals();
    // Round off the seams, where two edges lie in the same place.
    const normal = g.attributes.normal;
    const seen = new Map<string, number>();
    for (let v = 0; v < n; v++) {
      const key = `${c.piece[v] >= 2 ? c.piece[v] : 0}:${c.p[v * 3].toFixed(5)},${c.p[v * 3 + 1].toFixed(5)},${c.p[v * 3 + 2].toFixed(5)}`;
      const u = seen.get(key);
      if (u === undefined) {
        seen.set(key, v);
        continue;
      }
      // The same bones to the last figure, or the seam would gape.
      for (let q = 0; q < 4; q++) {
        index[v * 4 + q] = index[u * 4 + q];
        weight[v * 4 + q] = weight[u * 4 + q];
      }
      const nx = normal.getX(u) + normal.getX(v);
      const ny = normal.getY(u) + normal.getY(v);
      const nz = normal.getZ(u) + normal.getZ(v);
      const l = Math.hypot(nx, ny, nz) || 1;
      normal.setXYZ(u, nx / l, ny / l, nz / l);
      normal.setXYZ(v, nx / l, ny / l, nz / l);
    }
    return g;
  };

  /* ------------------------------------------------------- the garments */

  const TAU = Math.PI * 2;
  const top = 0.846;
  const tunic = cut();
  // Above the belt and below it, a row of points falling on the belt itself.
  const spin = (q: number) => (q - 0.5) * TAU;
  const point = (f: number, a: number, r: number) =>
    [cx + Math.sin(a) * r, f, cz + Math.cos(a) * r] as const;
  /** A woman's shoulders slope away below the edge of the neck, which would
   * stand off them like a collar: how far to let it down to lie on them, most
   * at the sides, and evenly, or the cloth would tear. */
  let slope = 0;
  if (sex === "female") {
    const out = tunicAt(top, Math.PI / 2)[0];
    let on = 0;
    for (const i of trunk)
      if (Math.abs(Math.abs(X[i] - cx) - out) < 0.01) on = Math.max(on, Y[i]);
    slope = Math.min(0.045, Math.max(0, top - on - 0.006));
  }
  const settle = (f: number, a: number) =>
    slope *
    smooth(0.79, top, f) *
    Math.abs(Math.sin(a)) ** (Math.cos(a) > 0 ? 2 : 0.8);
  sheet(tunic, 13, 56, (r, q) => {
    const f = top + (belt - top) * r;
    const a = spin(q);
    const [reach, shade] = tunicAt(f, a);
    // The neck is cut a little lower in front.
    const low = 0.014 * smooth(0.81, 0.846, f) * Math.max(0, Math.cos(a));
    const [x, y, z] = point(f - low, a, reach);
    return [x, y - settle(f, a), z, shade, PIECE.tunic];
  });
  sheet(tunic, sex === "male" ? 9 : 15, 56, (r, q) => {
    const f = belt + (hem - belt) * r;
    const a = spin(q);
    const [reach, shade] = tunicAt(Math.min(f, belt - 1e-4), a);
    const [x, y, z] = point(f + 0.004 * r * folds(a, r), a, reach);
    return [x, y, z, shade, PIECE.tunic];
  });
  sheet(tunic, 2, 36, (r, q) => {
    const a = spin(q);
    const [reach] = tunicAt(belt, a);
    const wide = sex === "male" ? 0.012 : 0.007;
    const [x, y, z] = point(
      belt + (0.5 - r) * 2 * wide,
      a,
      reach + (r === 0.5 ? 0.009 : 0.003),
    );
    return [x, y, z, r === 0.5 ? 1 : 0.7, PIECE.belt];
  });

  // A fighter's loincloth: folded low before and behind, higher at the hips,
  // under a broad belt; it lies on the body itself.
  const wrap = cut();
  const WAIST = 0.6;
  const girdle = (f: number, a: number) => trunkAt(Math.max(f, HIP))(a);
  // Stiff leather, which bridges the hollows of the back.
  const stiff = (a: number) => {
    let r = 0;
    for (const f of [WAIST - 0.02, WAIST, WAIST + 0.02])
      for (const d of [-0.3, 0, 0.3])
        r = Math.max(r, girdle(f, a + d) * Math.cos(d));
    return r;
  };
  sheet(wrap, 7, 48, (r, q) => {
    const a = spin(q);
    const front = Math.max(0, Math.cos(a)) ** 6;
    const back = Math.max(0, -Math.cos(a)) ** 3;
    const f = WAIST + (0.452 - 0.05 * front - 0.02 * back - WAIST) * r;
    const k = folds(a, r) * 0.6 + 0.4 * Math.sin(3 * a + r * 4);
    const out = girdle(f, a) * (1 + 0.1 * r) + 0.007 + (0.003 + 0.006 * r) * k;
    const [x, y, z] = point(f, a, out);
    return [x, y, z, (0.72 + 0.26 * smooth(0, 0.3, r)) * (1 + 0.16 * k), 0];
  });
  sheet(wrap, 4, 48, (r, q) => {
    const a = spin(q);
    const f = WAIST + 0.022 - 0.044 * r;
    const edge = r === 0 || r === 1;
    const [x, y, z] = point(f, a, stiff(a) + (edge ? 0.005 : 0.008));
    return [x, y, z, edge ? 0.55 : 1, PIECE.belt];
  });
  // The leather bands a charioteer is strapped up in, over his tunic.
  const straps = cut();
  for (let k = 0; k < 5; k++) {
    const mid = belt + 0.032 + k * 0.026;
    sheet(straps, 2, 40, (r, q) => {
      const a = spin(q);
      const f = mid + (0.5 - r) * 0.017 + 0.004 * Math.sin(a + k * 2);
      const [reach] = tunicAt(f, a);
      const edge = r !== 0.5;
      const [x, y, z] = point(f, a, reach + (edge ? 0.001 : 0.004));
      return [x, y, z, edge ? 0.6 : 1, PIECE.belt];
    });
  }

  for (const side of [-1, 1]) {
    const mine = arms.filter((i) => X[i] * side > 0);
    let x0 = 1;
    let x1 = 0;
    for (const i of mine) {
      x0 = Math.min(x0, X[i] * side);
      x1 = Math.max(x1, X[i] * side);
    }
    const from = x0 - 0.012;
    const to = x0 + (x1 - x0) * (sex === "male" ? 0.66 : 0.9);
    const ROWS = 6;
    const rings = Array.from({ length: ROWS + 1 }, (_, k) => {
      const x = Math.max(x0 + 0.012, from + ((to - from) * k) / ROWS);
      const by = mine.filter((i) => Math.abs(X[i] * side - x) < 0.016);
      let y = 0;
      let z = 0;
      for (const i of by) {
        y += Y[i] / by.length;
        z += Z[i] / by.length;
      }
      return { y, z, r: girth(by, Y, Z, y, z, () => true) };
    });
    sheet(tunic, ROWS, 24, (r, q) => {
      const k = Math.round(r * ROWS);
      const ring = rings[k];
      const a = spin(q) * -side;
      const fold =
        Math.sin(4 * a + side) * 0.6 + Math.sin(7 * a + 1 + r * 2) * 0.4;
      const reach =
        ring.r(a) * (k === 0 ? 0.84 : 0.9) +
        0.004 +
        0.013 * r +
        fold * 0.0055 * r;
      return [
        side * (from + (to - from) * r) + side * fold * 0.003 * r,
        ring.y + Math.sin(a) * reach,
        ring.z + Math.cos(a) * reach,
        (0.86 + 0.14 * smooth(0, 0.35, r)) * (1 + fold * 0.13 * r),
        PIECE.sleeve + r * 0.9,
      ];
    });
  }

  // What shows of the body when dressed: the rest is left out, not hidden.
  const [low, high] = covered(sex);
  const under = (i: number) =>
    Y[i] > low && Y[i] < high && Math.abs(X[i]) < 0.125;
  const whole = body.geometry.index;
  const limbs = new BufferGeometry();
  for (const [name, a] of Object.entries(body.geometry.attributes))
    limbs.setAttribute(name, a);
  const shown: number[] = [];
  const corners = whole?.count ?? pos.count;
  for (let i = 0; i < corners; i += 3) {
    const t = [i, i + 1, i + 2].map((k) => whole?.getX(k) ?? k);
    if (!t.some(under)) shown.push(...t);
  }
  limbs.setIndex(shown);

  return {
    limbs,
    tunic: sew(tunic, HANG[sex], hem),
    /** Made when asked for: most never wear them. */
    extras: {
      wrap: () => sew(wrap, 0.3, 0.4),
      straps: () => sew(straps, 0, hem),
    },
    measure: { base: minY, height: H } satisfies Measure,
  };
}
