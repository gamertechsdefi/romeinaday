/**
 * Different faces from one. Each is a set of small pushes and pulls about the
 * features of the head (a longer nose, a heavier jaw, eyes set closer), done
 * to the skin, eyes, brows, hair and beard alike, so that they still fit.
 */
import type { Vector3 } from "three";
import { smooth, type Warp } from "./shape";

/** What sets a face apart. Lengths in metres; the rest are shares. */
export type Face = {
  /** What the player calls it. */
  name: string;
  /** The whole head wider, and the face longer below the eyes. */
  wide?: number;
  long?: number;
  jaw?: number;
  chin?: number;
  /** The nose: wings wider, tip further out, tip lower, a bump on the bridge. */
  wings?: number;
  nose?: number;
  hook?: number;
  bump?: number;
  brow?: number;
  /** Brows less stern: raised at the inner ends, lowered at the outer. */
  mild?: number;
  /** Brows thinner, as a share. */
  thin?: number;
  /** The eyes: larger, further apart, outer corners raised. */
  eyes?: number;
  apart?: number;
  slant?: number;
  /** The hollow of the cheek filled, or sunk; and the cheekbone. */
  cheek?: number;
  bone?: number;
  lips?: number;
  mouth?: number;
  /** Corners of the mouth turned up. */
  smile?: number;
  ears?: number;
  /** Fat under the chin and jaw. */
  stout?: number;
};

export type Marks = {
  eye: readonly [number, number, number];
  brow: number;
  bridge: number;
  tip: number;
  mouth: number;
  chin: number;
};

/** Where the features are on the two heads, in metres from the head bone. */
export const MARKS = {
  male: {
    eye: [0.034, 0.099, 0.08],
    brow: 0.115,
    bridge: 0.1,
    tip: 0.055,
    mouth: 0.034,
    chin: -0.01,
  },
  female: {
    eye: [0.034, 0.106, 0.068],
    brow: 0.127,
    bridge: 0.106,
    tip: 0.062,
    mouth: 0.035,
    chin: -0.01,
  },
} satisfies Record<string, Marks>;

export const FACES: Record<"male" | "female" | "child", Face[]> = {
  male: [
    { name: "Strong" },
    {
      name: "Lean",
      wide: -0.07,
      long: 0.09,
      jaw: -0.009,
      cheek: -0.008,
      bone: 0.004,
      wings: -0.16,
      nose: 0.006,
      eyes: -0.06,
      ears: 0.006,
    },
    {
      name: "Hawkish",
      wide: -0.03,
      long: 0.03,
      nose: 0.011,
      hook: 0.007,
      bump: 0.006,
      brow: 0.004,
      apart: -0.0025,
      jaw: -0.005,
      chin: -0.004,
      lips: -0.002,
      cheek: -0.004,
    },
    {
      name: "Round",
      wide: 0.07,
      long: -0.06,
      jaw: 0.006,
      cheek: 0.011,
      stout: 0.02,
      wings: 0.3,
      nose: -0.003,
      brow: -0.004,
      chin: -0.005,
      mild: 0.004,
      eyes: -0.04,
      ears: 0.004,
    },
    {
      name: "Broad",
      wide: 0.035,
      jaw: 0.01,
      chin: 0.005,
      wings: 0.42,
      nose: -0.004,
      bump: -0.003,
      lips: 0.005,
      mouth: 0.1,
      apart: 0.002,
      bone: 0.005,
      brow: 0.002,
    },
    {
      name: "Fine",
      wide: -0.035,
      long: -0.03,
      jaw: -0.013,
      chin: -0.003,
      wings: -0.1,
      nose: -0.004,
      bump: -0.002,
      mild: 0.003,
      thin: 0.3,
      eyes: 0.12,
      brow: -0.005,
      lips: 0.003,
      cheek: 0.003,
    },
  ],
  female: [
    { name: "Strong" },
    {
      name: "Round",
      mild: 0.003,
      smile: 0.002,
      thin: 0.3,
      wide: 0.06,
      long: -0.06,
      cheek: 0.01,
      jaw: 0.004,
      stout: 0.01,
      wings: 0.2,
      nose: -0.003,
      eyes: 0.05,
    },
    {
      name: "Lean",
      mild: 0.003,
      thin: 0.4,
      wide: -0.06,
      long: 0.1,
      cheek: -0.007,
      bone: 0.004,
      nose: 0.007,
      bump: 0.003,
      jaw: -0.004,
      eyes: -0.05,
    },
    {
      name: "Broad",
      mild: 0.003,
      smile: 0.0015,
      thin: 0.15,
      wide: 0.03,
      wings: 0.42,
      lips: 0.005,
      mouth: 0.12,
      bone: 0.006,
      nose: -0.004,
      apart: 0.002,
      jaw: 0.006,
    },
    {
      name: "Hawkish",
      wide: -0.02,
      nose: 0.01,
      hook: 0.005,
      bump: 0.005,
      jaw: 0.005,
      chin: 0.005,
      lips: -0.002,
      slant: -0.002,
      apart: -0.002,
    },
  ],
  // From the child's own face (child.ts).
  child: [
    { name: "First", smile: 0.001 },
    {
      name: "Round",
      wide: 0.05,
      cheek: 0.008,
      wings: 0.2,
      ears: 0.005,
      long: -0.03,
    },
    {
      name: "Lean",
      wide: -0.05,
      long: 0.07,
      cheek: -0.004,
      nose: 0.005,
      ears: 0.007,
      jaw: -0.003,
    },
    {
      name: "Broad",
      wings: 0.35,
      lips: 0.004,
      mouth: 0.1,
      apart: 0.002,
      nose: -0.002,
    },
  ],
};

/**
 * The pushes and pulls of a face, for a head whose bone is at `head` and which
 * is `scale` times the size the marks were taken at.
 */
export function faceWarp(
  face: Face,
  marks: Marks,
  head: Vector3,
  scale = 1,
): Warp {
  const f = {
    wide: 0,
    long: 0,
    jaw: 0,
    chin: 0,
    wings: 0,
    nose: 0,
    hook: 0,
    bump: 0,
    brow: 0,
    mild: 0,
    thin: 0,
    eyes: 0,
    apart: 0,
    slant: 0,
    cheek: 0,
    bone: 0,
    lips: 0,
    mouth: 0,
    smile: 0,
    ears: 0,
    stout: 0,
    ...face,
  };
  const { eye, brow, bridge, tip, mouth, chin } = marks;
  return (p) => {
    let y = (p.y - head.y) / scale;
    if (y < -0.08) return false;
    const side = p.x < 0 ? -1 : 1;
    let x = Math.abs(p.x - head.x) / scale;
    let z = (p.z - head.z) / scale;
    // One bump of reach r round a point, from where the point began.
    const [x0, y0, z0] = [x, y, z];
    const near = (a: number, b: number, c: number, r: number) =>
      Math.exp(-((x0 - a) ** 2 + (y0 - b) ** 2 + (z0 - c) ** 2) / (r * r));

    // Nothing crosses the middle of the face.
    const off = smooth(0, 0.02, x0);
    const e = near(eye[0], eye[1], eye[2], 0.027);
    x += (x0 - eye[0]) * f.eyes * e * off;
    y += (y0 - eye[1]) * f.eyes * e;
    z += (z0 - eye[2]) * f.eyes * e * 0.5;
    x += f.apart * e * off;
    y += f.slant * e * Math.max(-1, Math.min(1, (x0 - eye[0]) / 0.015));

    z += f.brow * near(0.028, brow, 0.1, 0.024);
    y -= f.brow * 0.5 * near(0.02, brow, 0.1, 0.024);

    const arch =
      Math.exp(-(((y0 - brow - 0.002) / 0.014) ** 2)) * smooth(0.05, 0.075, z0);
    y += f.mild * arch * (1 - (x0 - 0.008) / 0.026) * smooth(0, 0.01, x0);
    y -= (y0 - brow - 0.002) * f.thin * arch;

    // The nose, from its bridge to the lip.
    const inNose =
      Math.exp(-((x0 / 0.025) ** 2)) *
      smooth(tip - 0.022, tip - 0.01, y0) *
      (1 - smooth(bridge - 0.012, bridge + 0.008, y0)) *
      smooth(0.08, 0.1, z0);
    const down = 1 - smooth(tip, bridge, y0);
    x += x0 * f.wings * inNose * down;
    z += f.nose * inNose * (0.25 + 0.75 * down);
    y -= f.hook * inNose * down * smooth(0.1, 0.125, z0);
    z +=
      f.bump *
      Math.exp(
        -((x0 / 0.013) ** 2) - ((y0 - (bridge + tip) / 2) / 0.013) ** 2,
      ) *
      smooth(0.08, 0.1, z0);

    const lip = near(0, mouth, 0.105, 0.021);
    z += f.lips * lip;
    y += (y0 - mouth) * f.lips * 45 * lip;
    y += f.smile * near(0.024, mouth, 0.092, 0.014) * smooth(0.004, 0.024, x0);
    x += x0 * f.mouth * near(0.014, mouth, 0.1, 0.026);

    x += f.jaw * near(0.058, 0.01, 0.03, 0.042) * off;
    z += f.chin * near(0, chin + 0.008, 0.1, 0.026);
    y -= Math.abs(f.chin) * 0.3 * near(0, chin, 0.1, 0.026);

    const fill = near(0.05, 0.04, 0.066, 0.03);
    x += f.cheek * fill * off;
    z += f.cheek * 0.45 * fill;
    const high = near(0.058, 0.075, 0.062, 0.022);
    x += f.bone * high * off;
    z += f.bone * 0.5 * high;

    const under = near(0.02, -0.02, 0.05, 0.045);
    z += f.stout * 0.55 * under;
    y -= f.stout * 0.5 * under;
    x += f.stout * 0.4 * near(0.055, -0.01, 0.02, 0.05) * off;

    x +=
      f.ears *
      smooth(0.076, 0.09, x0) *
      smooth(0.03, 0.06, y0) *
      (1 - smooth(0.115, 0.14, y0));

    // Longer below the eyes, and broader all over.
    const drop = Math.min(eye[1] - y0, eye[1] - chin + 0.01);
    if (drop > 0)
      y -= drop * f.long * smooth(-0.03, 0.05, z0) * smooth(-0.07, -0.02, y0);
    x *= 1 + f.wide * smooth(-0.06, 0.02, y0);

    p.set(head.x + x * side * scale, head.y + y * scale, head.z + z * scale);
    return true;
  };
}
