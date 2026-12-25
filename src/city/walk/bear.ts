/** An arm up to steady what is on that shoulder: a litter's pole, a goad. */
import { aim } from "./aim";

type Body = Parameters<typeof aim>[0];

/** Posed by hand over the walk; the other arm swings as it will. */
export function bear(b: Body, side: "l" | "r") {
  const x = side === "l" ? 1 : -1;
  b.model.updateMatrixWorld(true);
  aim(b, `upperarm_${side}`, `lowerarm_${side}`, [x * 0.3, -0.75, 0.6], 1);
  aim(b, `lowerarm_${side}`, `hand_${side}`, [x * -0.28, 0.8, 0.5], 1);
}

/** Lying back on a couch, legs out before them, one arm on the cushions. */
export function recline(b: Body) {
  b.model.updateMatrixWorld(true);
  aim(b, "spine_01", "spine_03", [0, 0.8, -0.6], 1);
  aim(b, "neck_01", "Head", [0.12, 1, -0.05], 1);
  for (const [s, x] of [
    ["l", 1],
    ["r", -1],
  ] as const) {
    aim(b, `thigh_${s}`, `calf_${s}`, [x * 0.1, x > 0 ? 0.3 : 0.1, 1], 1);
    aim(b, `calf_${s}`, `foot_${s}`, [x * -0.05, x > 0 ? -0.42 : -0.16, 1], 1);
    aim(b, `foot_${s}`, `ball_${s}`, [x * 0.2, 0.7, 0.7], 1);
  }
  aim(b, "upperarm_l", "lowerarm_l", [0.45, -0.75, -0.2], 1);
  aim(b, "lowerarm_l", "hand_l", [0.05, 0.05, 1], 1);
  aim(b, "upperarm_r", "lowerarm_r", [-0.25, -0.85, 0.35], 1);
  aim(b, "lowerarm_r", "hand_r", [0.45, 0.12, 0.85], 1);
}
