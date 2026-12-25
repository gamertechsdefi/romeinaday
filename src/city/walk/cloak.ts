/**
 * Cloaks. Unlike the tunics, which are cut on the body's rest pose with its
 * arms held out, these are laid on it as it stands, arms at its sides: the
 * cloth gathered in folds round the neck, pinned at a man's right shoulder,
 * and falling down the back behind the arms, which stay free. The finished
 * shape is then taken back to the rest pose, so that standing (and nearly so
 * walking) it is just as it was laid. Legs push it back as they pass behind
 * (see `garment` in cloth.ts).
 */
import {
  type AnimationClip,
  AnimationMixer,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  type Object3D,
  type SkinnedMesh,
  Vector3,
} from "three";
import { reachOf } from "./hair";
import { smooth } from "./shape";
import { type Measure, PIECE, type Sex } from "./tailor";

/** Shares of the wearer's height. */
const HEM: Record<Sex, number> = { male: 0.22, female: 0.22 };
/** The middle of the shoulders, from which the cloth is laid on them. */
const MIDDLE = 0.765;

const TAU = Math.PI * 2;

/** The bones as they are now, each from its rest pose. */
export function posedBones(body: SkinnedMesh) {
  const { bones, boneInverses } = body.skeleton;
  return bones.map((b, i) =>
    new Matrix4().multiplyMatrices(b.matrixWorld, boneInverses[i]),
  );
}

/** Where a mesh's points are once its bones have moved. */
function posed(g: BufferGeometry, moved: Matrix4[]) {
  const { position, skinIndex, skinWeight } = g.attributes;
  const out = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(i, k);
      if (w <= 0) continue;
      const e = moved[skinIndex.getComponent(i, k)].elements;
      out[i * 3] += w * (e[0] * x + e[4] * y + e[8] * z + e[12]);
      out[i * 3 + 1] += w * (e[1] * x + e[5] * y + e[9] * z + e[13]);
      out[i * 3 + 2] += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
  }
  return out;
}

/**
 * A cloak for a body in its tunic; its scene is left as it was. It takes a
 * while, so it stops now and then, for a frame to be drawn if need be.
 */
export function* cutCloak(
  scene: Object3D,
  body: SkinnedMesh,
  tunic: BufferGeometry,
  sex: Sex,
  clips: AnimationClip[],
  { base, height: H }: Measure,
): Generator<undefined, BufferGeometry> {
  // Stand easy, long enough to look about.
  const mixer = new AnimationMixer(scene);
  const idle = clips.find((c) => c.name === "Idle_Loop");
  if (idle) mixer.clipAction(idle).play();
  mixer.setTime(0.3);
  scene.updateMatrixWorld(true);
  const moved = posedBones(body);
  mixer.stopAllAction();
  mixer.uncacheRoot(scene);
  scene.updateMatrixWorld(true);

  const bones = body.skeleton.bones.map((b) => b.name);
  const bone = (name: string) => Math.max(0, bones.indexOf(name));
  const stood = new BufferGeometry();
  const dressed = posed(tunic, moved);
  stood.setAttribute("position", new BufferAttribute(dressed, 3));
  stood.setIndex(tunic.index);

  yield;

  // What the back of the cloak must clear: all but the forearms and hands.
  const flesh = posed(body.geometry, moved);
  // Kept by the square of the back they are in, to be found again quickly.
  const NEAR = 0.06;
  const square = (v: number) => Math.floor(v / NEAR);
  const solid = new Map<number, number[]>();
  const keep = (x: number, y: number, z: number) => {
    const key = square(x) * 1000 + square(y);
    const list = solid.get(key);
    if (list) list.push(x, y, z);
    else solid.set(key, [x, y, z]);
  };
  const { skinIndex, skinWeight } = body.geometry.attributes;
  const loose = bones.map((n) =>
    /^(lowerarm|hand|thumb|index|middle|ring|pinky|Head|neck)/.test(n),
  );
  for (let i = 0; i < flesh.length / 3; i++) {
    let free = 0;
    for (let k = 0; k < 4; k++)
      if (loose[skinIndex.getComponent(i, k)])
        free += skinWeight.getComponent(i, k);
    if (free < 0.5 && flesh[i * 3 + 2] < 0.02)
      keep(flesh[i * 3], flesh[i * 3 + 1], flesh[i * 3 + 2]);
  }
  for (let i = 0; i < dressed.length; i += 3)
    if (dressed[i + 2] < 0.02) keep(dressed[i], dressed[i + 1], dressed[i + 2]);
  /** How far back the body reaches near a place. */
  const behind = (x: number, y: number) => {
    let z = 0;
    for (let u = square(x) - 1; u <= square(x) + 1; u++)
      for (let v = square(y) - 1; v <= square(y) + 1; v++) {
        const some = solid.get(u * 1000 + v);
        if (!some) continue;
        for (let i = 0; i < some.length; i += 3) {
          const dx = some[i] - x;
          const dy = some[i + 1] - y;
          const near = dx * dx + dy * dy;
          if (near < NEAR * NEAR) z = Math.min(z, some[i + 2] + near * 12);
        }
      }
    return z;
  };

  yield;

  const chest = new Vector3()
    .setFromMatrixPosition(body.skeleton.bones[bone("spine_03")].matrixWorld)
    .applyMatrix4(moved[bone("spine_03")]);
  const from = new Vector3(0, base + MIDDLE * H, chest.z - 0.02);
  const reach = reachOf(stood, from, { far: true, low: -0.3 });
  yield;
  const d = new Vector3();
  /** On the shoulders or chest at an angle from the front, and a height angle. */
  const on = (a: number, e: number, lift: number) => {
    let r = 0;
    let up = e;
    for (let k = 0; k < 12 && !r; k++) {
      d.set(
        Math.sin(a) * Math.cos(up),
        Math.sin(up),
        Math.cos(a) * Math.cos(up),
      );
      r = reach(d);
      // Over the opening of the neck there is nothing: come down to the cloth.
      if (!r) up -= 0.06;
    }
    return d
      .clone()
      .multiplyScalar(r + lift)
      .add(from);
  };

  const p: number[] = [];
  const shade: number[] = [];
  const piece: number[] = [];
  const weights: [number, number][][] = [];
  const idx: number[] = [];
  const put = (
    at: Vector3,
    light: number,
    part: number,
    by: [number, number][],
  ) => {
    p.push(at.x, at.y, at.z);
    shade.push(light);
    piece.push(part);
    weights.push(by);
  };
  const mesh = (first: number, rows: number, cols: number) => {
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const a = first + r * (cols + 1) + c;
        const b = a + cols + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
  };
  const S3 = bone("spine_03");
  const S1 = bone("spine_01");
  const HIPS = bone("pelvis");
  const collar = (x: number) =>
    x > 0 ? bone("clavicle_l") : bone("clavicle_r");
  /** Lying on the shoulders, it goes with them as well as with the chest. */
  const laid = (x: number): [number, number][] => {
    const w = 0.55 * smooth(0.05, 0.15, Math.abs(x));
    return [
      [S3, 1 - w],
      [collar(x), w],
    ];
  };

  /* The gathers round the neck: a loop of cloth with its folds along it. */
  const PIN = -0.62;
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  const line = (a: number) => {
    const c = Math.cos(a);
    const front = Math.max(0, c);
    // Low across the chest, lower towards the side away from the pin.
    const sag = sex === "male" ? 0.62 : 0.72;
    const swing = Math.exp(-(((a - 0.18) / 0.75) ** 2));
    const e =
      0.84 - 0.1 * Math.max(0, -c) - front * 0.24 - (sag - 0.24) * swing;
    return on(a, e, 0.006);
  };
  const LOOP = 72;
  const ROUND = 16;
  const loop = Array.from({ length: LOOP }, (_, i) =>
    line(wrap(Math.PI + (i / LOOP) * TAU)),
  );
  // Smooth, so that it lies in one sweep.
  for (let pass = 0; pass < 4; pass++) {
    const was = loop.map((v) => v.clone());
    loop.forEach((v, i) => {
      v.multiplyScalar(2)
        .add(was[(i + 1) % LOOP])
        .add(was[(i + LOOP - 1) % LOOP])
        .divideScalar(4);
    });
  }
  const go = new Vector3();
  const out = new Vector3();
  const side = new Vector3();
  const v = new Vector3();
  const first = p.length / 3;
  for (let i = 0; i <= LOOP; i++) {
    const at = loop[i % LOOP];
    const a = wrap(Math.PI + (i / LOOP) * TAU);
    go.copy(loop[(i + 1) % LOOP])
      .sub(loop[(i + LOOP - 1) % LOOP])
      .normalize();
    out.copy(at).sub(from).normalize();
    side.crossVectors(go, out).normalize();
    out.crossVectors(side, go).normalize();
    // Drawn together at the pin.
    const pinned = sex === "male" ? Math.exp(-(((a - PIN) / 0.2) ** 2)) : 0;
    const wide = (sex === "male" ? 0.052 : 0.058) * (1 - 0.45 * pinned);
    const thick = 0.02 * (1 + 0.25 * pinned);
    for (let q = 0; q <= ROUND; q++) {
      const t = (q / ROUND) * TAU;
      const fold =
        0.6 * Math.sin(5 * t + Math.sin(a * 2) * 1.1 + 0.4) +
        0.4 * Math.sin(3 * t - a + 1);
      const upper = Math.max(0, Math.sin(t));
      const k = 1 + fold * 0.2 * (0.35 + 0.65 * upper);
      v.copy(at)
        .addScaledVector(side, Math.cos(t) * wide * (1 + fold * 0.04))
        .addScaledVector(out, Math.sin(t) * thick * k);
      put(
        v,
        (0.8 + 0.17 * upper) * (1 + 0.24 * fold),
        PIECE.cloak + 0.2,
        laid(v.x),
      );
    }
  }
  mesh(first, LOOP, ROUND);

  yield;

  /* The fall down the back, from under the gathers. */
  const ACROSS = 44;
  const OVER = 7;
  const DOWN = 22;
  const hem = base + HEM[sex] * H;
  const grid: Vector3[][] = [];
  const lay = (u: number, t: number) => {
    const a = Math.PI - u * 1.5;
    const side = smooth(0.45, 1, Math.abs(u));
    const e = 0.7 + (0.05 + 0.3 * side - 0.7) * t;
    return on(a, e, 0.012 + 0.006 * t);
  };
  for (let r = 0; r <= OVER; r++)
    grid.push(
      Array.from({ length: ACROSS + 1 }, (_, c) =>
        lay((c / ACROSS) * 2 - 1, r / OVER),
      ),
    );
  yield;
  // Half as wide as this, down the back: in at the waist, clear of the arms.
  const half = (f: number) =>
    H *
    (0.098 +
      0.02 * smooth(0.62, 0.78, f) +
      (sex === "male" ? 0.05 : 0.062) * smooth(0.6, HEM[sex], f));
  const start = grid[OVER];
  for (let r = 1; r <= DOWN; r++) {
    const above = grid[grid.length - 1];
    const q = r / DOWN;
    const row = start.map((s, c) => {
      const u = (c / ACROSS) * 2 - 1;
      const y = s.y + (hem - s.y) * q;
      const drop = above[c].y - y;
      const x = s.x + (u * half((y - base) / H) - s.x) * smooth(0, 0.3, q);
      const want = behind(x, y) - 0.026;
      // It hangs from what sticks out above, swinging in only a little.
      const z = Math.max(
        above[c].z - drop * 1.8,
        Math.min(want, above[c].z + drop * 0.16),
      );
      return new Vector3(x, y, z);
    });
    grid.push(row);
    if (r % 6 === 0) yield;
  }
  // Even out what the body printed through, side to side and up and down.
  for (let pass = 0; pass < 3; pass++) {
    const was = grid.map((row) => row.map((g) => g.z));
    for (let r = OVER + 1; r < grid.length; r++)
      for (let c = 0; c <= ACROSS; c++) {
        const l = was[r][Math.max(0, c - 1)];
        const n = was[r][Math.min(ACROSS, c + 1)];
        const o = was[r - 1][c];
        const b = was[Math.min(grid.length - 1, r + 1)][c];
        grid[r][c].z = Math.min(
          was[r][c] + 0.002,
          (l + n + o + b + 2 * was[r][c]) / 6,
        );
      }
  }
  const under = p.length / 3;
  grid.forEach((row, r) => {
    row.forEach((g, c) => {
      const u = (c / ACROSS) * 2 - 1;
      const f = (g.y - base) / H;
      const t = smooth(0, 1, Math.max(0, r - OVER * 0.5) / (grid.length - 1));
      const fold =
        0.55 * Math.sin(u * 10.5 + 0.7) +
        0.45 * Math.sin(u * 17 + 1.9 + t * 1.2) +
        0.2 * Math.sin(u * 4 - t);
      const deep = 0.0025 + 0.021 * t ** 0.8;
      v.copy(g);
      v.z -= (fold + 0.6) * deep;
      v.x += Math.cos(u * 10.5 + 0.7) * deep * 0.35;
      // Round the legs a little at its edges.
      v.z += Math.abs(u) ** 3 * 0.05 * t;
      const chestward = smooth(0.6, 0.74, f);
      const hips = 1 - smooth(0.5, 0.64, f);
      const on = r <= OVER ? laid(v.x) : [];
      put(
        v,
        (1 + fold * (0.07 + 0.2 * t)) * 0.92,
        PIECE.cloak + 0.9 * Math.abs(u),
        r <= OVER
          ? on
          : [
              [S3, chestward * (1 - hips)],
              [S1, (1 - chestward) * (1 - hips)],
              [HIPS, hips],
            ],
      );
    });
  });
  mesh(under, grid.length - 1, ACROSS);

  yield;

  /* The brooch. */
  if (sex === "male") {
    const a = Math.round(((PIN + Math.PI) / TAU) * LOOP) % LOOP;
    const at = loop[a];
    out.copy(at).sub(from).normalize();
    go.set(0, 1, 0).cross(out).normalize();
    side.crossVectors(out, go);
    const k0 = p.length / 3;
    const RINGS = [
      [0, 0.036],
      [0.011, 0.035],
      [0.015, 0.031],
      [0.021, 0.032],
      [0.026, 0.024],
    ];
    for (const [r, h] of RINGS)
      for (let q = 0; q <= 14; q++) {
        const t = (q / 14) * TAU;
        v.copy(at)
          .addScaledVector(go, Math.cos(t) * r)
          .addScaledVector(side, Math.sin(t) * r)
          .addScaledVector(out, h);
        put(v, 1, PIECE.brooch, laid(v.x));
      }
    mesh(k0, RINGS.length - 1, 14);
  }

  yield;

  /* Back to the rest pose. */
  const n = shade.length;
  const position = new Float32Array(n * 3);
  const color = new Float32Array(n * 3);
  const fit = new Float32Array(n * 4);
  const index = new Uint16Array(n * 4);
  const weight = new Float32Array(n * 4);
  const m = new Matrix4();
  for (let i = 0; i < n; i++) {
    v.fromArray(p, i * 3);
    fit.set([v.x / H, (v.y - base) / H, v.z / H, piece[i]], i * 4);
    m.elements.fill(0);
    weights[i].forEach(([b, w], k) => {
      index[i * 4 + k] = b;
      weight[i * 4 + k] = w;
      for (let j = 0; j < 16; j++) m.elements[j] += moved[b].elements[j] * w;
    });
    v.applyMatrix4(m.invert()).toArray(position, i * 3);
    color.fill(shade[i], i * 3, i * 3 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("color", new BufferAttribute(color, 3));
  g.setAttribute("aFit", new BufferAttribute(fit, 4));
  g.setAttribute("skinIndex", new BufferAttribute(index, 4));
  g.setAttribute("skinWeight", new BufferAttribute(weight, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
