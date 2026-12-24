/** Swimming, posed by hand: there is no clip for it. The body lies along the
 * surface for the crawl, and stands in the water when it stops. */
import type { Object3D } from "three";
import { FLOATS_AT } from "../swim/place";
import { aim } from "./aim";

type Body = { model: Object3D; bone: Record<string, Object3D> };

/** How far over they lie at full stretch, radians. */
const PRONE = 1.42;
/** The hips' height when lying, and how far they are behind the head. */
const HIPS = 0.95;

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * `wet` 0..1: in the water at all; `lie` 0..1: stretched out; `turn`: the
 * arms' round, radians. After the clips, and over them.
 */
export function swim(b: Body, wet: number, lie: number, turn: number) {
  if (wet < 0.01) return;
  const l = smooth(lie) * wet;
  const m = b.model;
  m.rotation.x += l * PRONE + (1 - l) * wet * 0.12;
  // Rolling to each arm as it reaches.
  m.rotation.y = l * 0.4 * Math.sin(turn);
  m.position.y +=
    l * (-FLOATS_AT - 0.3) + (1 - l) * wet * 0.03 * Math.sin(turn);
  m.position.z -= l * HIPS;
  m.updateMatrixWorld(true);

  aim(b, "neck_01", "Head", [0, 1, -0.55 * l], l);
  for (const [s, x, half] of [
    ["l", 1, 0],
    ["r", -1, Math.PI],
  ] as const) {
    // The crawl: ahead, down through the water, back, and over again.
    const a = turn + half;
    const over = Math.max(0, -Math.sin(a));
    const bent = a + 0.25 + 0.9 * over;
    // Treading water: arms sculling out to the sides.
    const scull = 0.35 * Math.sin(turn * 1.3);
    const mix = (from: number, to: number) => from + (to - from) * l;
    aim(
      b,
      `upperarm_${s}`,
      `lowerarm_${s}`,
      [
        x * mix(0.9, 0.22 + 0.3 * over),
        mix(-0.35, Math.cos(a)),
        mix(0.45 + scull, Math.sin(a)),
      ],
      wet,
    );
    aim(
      b,
      `lowerarm_${s}`,
      `hand_${s}`,
      [
        x * mix(0.5 - scull, 0.08),
        mix(-0.05, Math.cos(bent)),
        mix(0.85, Math.sin(bent)),
      ],
      wet,
    );
    // Kicking from the hip, toes pointed; or, upright, pedalling slowly.
    const k = turn * 3 + half;
    const p = turn * 0.9 + half;
    aim(
      b,
      `thigh_${s}`,
      `calf_${s}`,
      [
        x * mix(0.25, 0.09),
        -1,
        mix(0.45 + 0.35 * Math.sin(p), 0.2 * Math.sin(k)),
      ],
      wet,
    );
    aim(
      b,
      `calf_${s}`,
      `foot_${s}`,
      [
        x * 0.05,
        -1,
        mix(-0.35 + 0.35 * Math.cos(p), -0.12 + 0.24 * Math.sin(k - 0.9)),
      ],
      wet,
    );
    aim(b, `foot_${s}`, `ball_${s}`, [x * 0.05, -1, mix(0.6, 0.15)], wet);
  }
}
