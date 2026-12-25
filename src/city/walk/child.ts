/**
 * Children: not small adults, but a body of their own. The woman's body,
 * the slighter of the two, is given a child's proportions (six heads tall
 * rather than seven and a half, short in the leg, narrow and flat in the
 * trunk) and a child's face: large eyes set low, a small nose and chin, full
 * cheeks. Boys and girls alike; their hair and clothes tell them apart.
 */
import { type Object3D, Vector3 } from "three";
import { type Face, faceWarp, MARKS, type Marks } from "./faces";
import { pieces } from "./hair";
import { bend, remould, skinned, smooth } from "./shape";

/** How much larger the head is on the body than an adult's. */
export const HEAD = 1.34;

const FACE: Face = {
  name: "Child",
  long: -0.13,
  jaw: -0.008,
  chin: -0.007,
  cheek: 0.01,
  bone: -0.003,
  nose: -0.011,
  wings: -0.12,
  bump: -0.004,
  hook: -0.003,
  brow: -0.005,
  mild: 0.0032,
  smile: 0.0045,
  thin: 0.45,
  eyes: 0.2,
  lips: 0.001,
  mouth: -0.14,
};

/** Where the features come to, for the small differences between children. */
export const CHILD_MARKS: Marks = {
  ...MARKS.female,
  tip: 0.068,
  mouth: 0.044,
  chin: 0.004,
};

/** Straight lines between [at, value] pairs. */
function along(pairs: readonly (readonly [number, number])[], x: number) {
  if (x <= pairs[0][0]) return pairs[0][1];
  for (let i = 1; i < pairs.length; i++) {
    const [b, w] = pairs[i];
    const [a, v] = pairs[i - 1];
    if (x <= b) return v + (w - v) * smooth(a, b, x);
  }
  return pairs[pairs.length - 1][1];
}

/** How broad a child is beside the woman, by height up her body. */
const BROAD = [
  [0.1, 0.92],
  [0.45, 0.88],
  [0.9, 0.8],
  [1.08, 0.99],
  [1.27, 0.86],
  [1.42, 0.8],
  [1.5, 0.86],
] as const;

/** The woman's joints: hips, shoulder. */
const HIP = 0.944;
const SHOULDER = [0.152, 1.418, -0.054] as const;

/** Turns a settled copy of the woman's body into a child's. */
export function makeChild(scene: Object3D) {
  scene.updateMatrixWorld(true);
  const head = new Vector3();
  scene.getObjectByName("Head")?.getWorldPosition(head);
  const face = faceWarp(FACE, MARKS.female, head);

  const body = (p: Vector3) => {
    const { x, y } = p;
    let { z } = p;
    const out = Math.abs(x);
    const arm = smooth(0.15, 0.22, out) * smooth(1.2, 1.3, y);
    // A flat chest, and less behind.
    const front = smooth(1.08, 1.16, y) * (1 - smooth(1.36, 1.46, y));
    if (z > 0.05) z -= (z - 0.05) * 0.72 * front;
    const seat = smooth(0.78, 0.86, y) * (1 - smooth(1, 1.08, y));
    if (z < -0.08) z -= (z + 0.08) * 0.6 * seat;
    // A little belly.
    z += 0.012 * smooth(0, 0.06, z) * Math.exp(-(((y - 1.06) / 0.08) ** 2));

    let up = y < HIP ? y * 0.9 : HIP * 0.9 + (y - HIP) * 0.93;
    // A short neck.
    up -= Math.max(0, y - 1.45) * 0.45;
    const sh = HIP * 0.9 + (SHOULDER[1] - HIP) * 0.93;
    up += (sh + (y - SHOULDER[1]) * 0.86 - up) * arm;
    const deep = -0.03 + (z + 0.03) * 0.88;
    const round = SHOULDER[2] + (z - SHOULDER[2]) * 0.86;
    const k = along(BROAD, y);
    const across =
      out <= SHOULDER[0]
        ? out * k
        : SHOULDER[0] * k + (out - SHOULDER[0]) * 0.94;
    p.set(Math.sign(x) * across, up, deep + (round - deep) * arm);
  };
  const to = head.clone();
  body(to);

  // The woman's painted lashes are left off: only the brows, the higher pair.
  for (const m of skinned(scene)) {
    if (m.name !== "Eyebrows") continue;
    const at = m.geometry.attributes.position;
    const brows = pieces(m.geometry).filter(
      (list) =>
        list.reduce((a, i) => a + at.getY(i), 0) / list.length - head.y >
        MARKS.female.brow - 0.012,
    );
    m.geometry = bend(m.geometry, () => false);
    m.geometry.setIndex(brows.flat());
  }

  const q = new Vector3();
  remould(scene, (p, share) => {
    q.copy(p);
    body(p);
    if (share === 0) return;
    face(q, 0);
    q.sub(head).multiplyScalar(HEAD).add(to);
    p.lerp(q, share);
  });
}
