/**
 * Horses, made in code: a body, and legs in two parts that a gallop swings
 * from the hip and folds at the knee. All the horses of a race are three
 * draws, whatever their number, so a phone can run sixteen.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** A ring of a limb: its middle (y, z), its half width and height, its tilt. */
export type Ring = [
  y: number,
  z: number,
  rx: number,
  ry: number,
  tilt?: number,
];

/** A smooth skin over rings, darkened to `shade` (the coat's own is 1). */
export function loft(rings: Ring[], shade: number, x = 0, sides = 10) {
  const pos: number[] = [];
  const index: number[] = [];
  rings.forEach(([y, z, rx, ry, tilt = 0], i) => {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const up = Math.sin(a) * ry;
      pos.push(
        x + Math.cos(a) * rx,
        y + up * Math.cos(tilt),
        z - up * Math.sin(tilt),
      );
      if (i === 0) continue;
      const p = (i - 1) * sides + k;
      const q = (i - 1) * sides + ((k + 1) % sides);
      index.push(p, q, p + sides, q, q + sides, p + sides);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(pos.length).fill(shade), 3),
  );
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const DARK = 0.16;
/** Hips and shoulders, where the legs hang from; and the knee below them. */
const HIP = { y: 1.06, fore: 0.5, hind: -0.55, x: 0.15 };
const KNEE = 0.5;

function bodyShape() {
  return mergeGeometries([
    loft(
      [
        [1.18, -0.8, 0.03, 0.05],
        [1.18, -0.74, 0.17, 0.2],
        [1.18, -0.55, 0.26, 0.31],
        [1.14, -0.25, 0.26, 0.29],
        [1.11, 0.1, 0.27, 0.32],
        [1.14, 0.42, 0.24, 0.34],
        [1.16, 0.64, 0.17, 0.27],
        [1.16, 0.74, 0.04, 0.08],
      ],
      1,
      0,
      14,
    ),
    // The neck, up and forward, and the head down from the poll.
    loft(
      [
        [1.2, 0.42, 0.16, 0.3, 0.55],
        [1.42, 0.68, 0.11, 0.21, 0.75],
        [1.62, 0.88, 0.085, 0.15, 0.8],
        [1.78, 1.02, 0.07, 0.11, 0.6],
        [1.82, 1.06, 0.03, 0.05, 0.4],
      ],
      1,
    ),
    loft(
      [
        [1.84, 0.98, 0.03, 0.05, -0.6],
        [1.79, 1.06, 0.085, 0.13, -0.6],
        [1.68, 1.2, 0.075, 0.115, -0.65],
        [1.56, 1.36, 0.05, 0.075, -0.65],
        [1.49, 1.45, 0.05, 0.065, -0.65],
        [1.46, 1.49, 0.015, 0.02, -0.65],
      ],
      1,
    ),
    ...[-0.055, 0.055].map((x) =>
      loft(
        [
          [1.88, 1.0, 0.028, 0.02, 1.4],
          [1.95, 1.01, 0.022, 0.014, 1.4],
          [2.01, 1.03, 0.003, 0.003, 1.4],
        ],
        0.8,
        x,
        6,
      ),
    ),
    // Mane, muzzle and tail.
    loft(
      [
        [1.44, 0.34, 0.012, 0.05, 0.6],
        [1.62, 0.56, 0.03, 0.09, 0.75],
        [1.78, 0.76, 0.03, 0.09, 0.75],
        [1.92, 0.94, 0.025, 0.06, 0.4],
        [1.9, 1.08, 0.01, 0.02, -0.4],
      ],
      DARK,
      0,
      6,
    ),
    loft(
      [
        [1.3, -0.74, 0.03, 0.03, 0.2],
        [1.3, -0.92, 0.05, 0.05, 0.2],
        [1.18, -1.15, 0.07, 0.075, -0.4],
        [0.98, -1.38, 0.06, 0.07, -0.6],
        [0.82, -1.55, 0.01, 0.01, -0.6],
      ],
      DARK,
      0,
      7,
    ),
  ]);
}

/** Each part of a leg hangs from its own joint, down -y. */
const upperShape = () =>
  loft(
    [
      [0.12, 0, 0.09, 0.13, Math.PI / 2],
      [0, 0, 0.095, 0.15, Math.PI / 2],
      [-0.2, 0, 0.07, 0.1, Math.PI / 2],
      [-0.42, 0, 0.045, 0.055, Math.PI / 2],
      [-KNEE - 0.03, 0, 0.045, 0.05, Math.PI / 2],
    ],
    0.92,
    0,
    8,
  );
const lowerShape = () =>
  mergeGeometries([
    loft(
      [
        [0.03, 0, 0.042, 0.046, Math.PI / 2],
        [-0.18, 0, 0.028, 0.034, Math.PI / 2],
        [-0.38, 0, 0.032, 0.038, Math.PI / 2],
        [-0.46, 0.03, 0.036, 0.045, Math.PI / 2],
      ],
      0.45,
      0,
      7,
    ),
    loft(
      [
        [-0.44, 0.03, 0.036, 0.045, Math.PI / 2],
        [-0.54, 0.05, 0.058, 0.075, Math.PI / 2],
        [-0.545, 0.05, 0.004, 0.004, Math.PI / 2],
      ],
      0.1,
      0,
      7,
    ),
  ]);

/** Bays, chestnuts, blacks and greys. */
const COATS = [
  "#7a4526",
  "#5b3018",
  "#8d5a30",
  "#2c211b",
  "#b9b2a6",
  "#6a3a20",
];

/** In a gallop the four feet fall one after another: where in the stride. */
const FALL = [0, 0.1, 0.42, 0.54];
/** In a trot, by pairs across the body. */
const TROT = [0, 0.5, 0.5, 0];
const GONE = new Matrix4().makeScale(0, 0, 0);

const at = new Vector3();
const spin = new Quaternion();
const turn = new Euler();
const one = new Vector3(1, 1, 1);
const local = new Matrix4();
const horse = new Matrix4();
const moved = { rise: 0, tilt: 0 };
const leg = new Matrix4();

function set(m: Matrix4, x: number, y: number, z: number, pitch: number) {
  return m.compose(
    at.set(x, y, z),
    spin.setFromEuler(turn.set(pitch, 0, 0)),
    one,
  );
}

export function makeHorses(count: number) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
  });
  const many = (g: BufferGeometry, n: number) => {
    const m = new InstancedMesh(g, material, n);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const bodies = many(bodyShape(), count);
  const uppers = many(upperShape(), count * 4);
  const lowers = many(lowerShape(), count * 4);
  const root = new Group().add(bodies, uppers, lowers);

  return {
    root,
    /** What colour each is; the same `seed`, the same horses. */
    coats(seed: number) {
      const c = new Color();
      for (let i = 0; i < count; i++) {
        // A team of four alike, but for the odd one.
        const k = (seed + Math.floor(i / 4) * 5 + (i % 7 === 3 ? 1 : 0)) >>> 0;
        c.set(COATS[k % COATS.length]);
        bodies.setColorAt(i, c);
        for (let l = 0; l < 4; l++) {
          uppers.setColorAt(i * 4 + l, c);
          lowers.setColorAt(i * 4 + l, c);
        }
      }
      for (const m of [bodies, uppers, lowers])
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
    },
    /**
     * Put horse `i` at `where` (a frame facing +z). `phase` counts strides;
     * `go` is 0 standing to 1 at full gallop; `gallop` 0 for a trot.
     * Returns how far its back has risen, and how it has tipped forward: the
     * same object each time.
     */
    pose(i: number, where: Matrix4, phase: number, go: number, gallop = 1) {
      const w = phase * Math.PI * 2;
      const bob =
        go *
        (gallop * (0.05 + 0.07 * Math.sin(w)) +
          (1 - gallop) * 0.045 * (1 + Math.sin(2 * w)));
      const pitch = go * gallop * 0.07 * Math.cos(w);
      horse.multiplyMatrices(where, set(local, 0, bob, 0, pitch));
      bodies.setMatrixAt(i, horse);
      for (let l = 0; l < 4; l++) {
        const hind = l < 2;
        const fall = TROT[l] + (FALL[l] - TROT[l]) * gallop;
        const a = w + fall * Math.PI * 2;
        // Reaching forward is a turn towards -x.
        const swing = go * (hind ? 0.72 : 0.78) * Math.sin(a) + go * 0.06;
        // Folded while it comes forward, straight while it pushes.
        const fold = go * 1.45 * Math.max(0, -Math.cos(a)) + 0.02;
        set(
          local,
          l % 2 ? HIP.x : -HIP.x,
          HIP.y,
          hind ? HIP.hind : HIP.fore,
          swing,
        );
        leg.multiplyMatrices(horse, local);
        uppers.setMatrixAt(i * 4 + l, leg);
        leg.multiply(set(local, 0, -KNEE, 0, fold));
        lowers.setMatrixAt(i * 4 + l, leg);
      }
      moved.rise = bob;
      moved.tilt = pitch;
      return moved;
    },
    /** Where the body of horse `i` was put, for what it carries. */
    body(i: number, out: Matrix4) {
      bodies.getMatrixAt(i, out);
    },
    /** One horse's colour. */
    coat(i: number, k: number) {
      const c = new Color(COATS[k % COATS.length]);
      bodies.setColorAt(i, c);
      for (let l = 0; l < 4; l++) {
        uppers.setColorAt(i * 4 + l, c);
        lowers.setColorAt(i * 4 + l, c);
      }
      for (const m of [bodies, uppers, lowers])
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
    },
    hide(i: number) {
      bodies.setMatrixAt(i, GONE);
      for (let l = 0; l < 4; l++) {
        uppers.setMatrixAt(i * 4 + l, GONE);
        lowers.setMatrixAt(i * 4 + l, GONE);
      }
    },
    done() {
      for (const m of [bodies, uppers, lowers])
        m.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const m of [bodies, uppers, lowers]) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
    },
  };
}
