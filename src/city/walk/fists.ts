/**
 * Fighting, posed by hand over whatever the clips are doing: fists or a
 * weapon up, jabs, hooks and heavy blows, kicks, and a guard before the face.
 * The one cut of a sword there is a clip for is left to it (Citizen.tsx).
 */
import type { MoveId } from "../crime/moves";
import { aim } from "./aim";

type Body = Parameters<typeof aim>[0];
type Dir = [number, number, number];
const SIDES = [
  ["l", 1],
  ["r", -1],
] as const;

/** Seconds each takes to play. */
export const PLAYS: Record<MoveId, number> = {
  quick: 0.42,
  heavy: 0.62,
  kick: 0.56,
};
/** Longer than any of them: not in the middle of one. */
export const PUNCH_S = 0.42;

export type Fighting = {
  /** Fists up, or the weapon out before them, 0..1. */
  guard: number;
  /** Arms up before the face, 0..1. */
  block: number;
  /** Drawn back for a heavy blow, 0..1. */
  wind: number;
  move: MoveId;
  /** 0..1 through it; outside that, none. */
  t: number;
  /** Which of a run of quick ones. */
  run: number;
  armed: boolean;
  /** On their feet and not running: the legs may be posed too, 0..1. */
  still: number;
};

const ease = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};
/** Out fast, back slower, at its furthest at `top`. */
const out = (t: number, top: number) =>
  t <= 0 || t >= 1 ? 0 : ease(t < top ? t / top : (1 - t) / (1 - top));
const mix = (a: Dir, b: Dir, k: number): Dir => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** Whether the clip of a sword cut plays, and the arms are left to it. */
export const cuts = (f: Pick<Fighting, "armed" | "move" | "run">) =>
  f.armed && f.move === "quick" && f.run % 3 === 0;

/** Turns the body into the blow as well: call it with the model faced its way. */
export function fight(b: Body, f: Fighting) {
  const on = f.t > 0 && f.t < 1;
  const up = Math.max(f.guard, f.block, f.wind, Number(on));
  if (up < 0.01) return;
  const clip = on && cuts(f);
  const kick = on && f.move === "kick" ? out(f.t, 0.42) : 0;
  const heavy = f.move === "heavy";
  const left = !f.armed && !heavy && f.run % 2 === 0;
  const hit = on && !kick && !clip ? out(f.t, heavy ? 0.42 : 0.35) : 0;
  // The arm goes back while the button is down, and on into the blow.
  const back = Math.max(f.wind, on && heavy ? 1 - ease(f.t / 0.25) : 0);
  const hook = !f.armed && (heavy || f.run % 3 === 2);
  const over = f.armed && heavy;
  const across = f.armed && !heavy && f.run % 3 === 2;

  const twist = left ? -1 : 1;
  b.model.rotation.y +=
    twist * ((hook ? 0.55 : 0.3) * hit - 0.4 * back) + 0.12 * kick;
  b.model.updateMatrixWorld(true);
  if (!clip)
    aim(
      b,
      "spine_01",
      "spine_03",
      [
        0.1 * kick,
        1,
        0.1 + 0.24 * hit + 0.12 * f.block - 0.16 * back - 0.55 * kick,
      ],
      up,
    );

  for (const [s, x] of SIDES) {
    // The hand that strikes: with a weapon, always the right.
    const mine = (s === "l") === left;
    const h = mine ? hit : 0;
    const r = mine ? back : 0;
    let upper: Dir = [x * 0.35, -0.85, 0.45];
    let lower: Dir = [x * -0.35, 0.8, 0.6];
    if (f.armed && s === "r") {
      upper = [-0.3, -0.75, 0.35];
      lower = [0.05, 0.25, 1];
    }
    upper = mix(
      upper,
      over ? [x * 0.35, 0.85, -0.2] : [x * 0.95, -0.15, -0.55],
      r,
    );
    lower = mix(
      lower,
      over ? [x * -0.1, 0.8, -0.75] : [x * -0.2, 0.35, 0.8],
      r,
    );
    if (h > 0) {
      const to: [Dir, Dir] = hook
        ? [
            [x * 0.55, 0.05, 0.85],
            [x * -0.85, 0.12, 0.6],
          ]
        : over
          ? [
              [x * 0.05, -0.1, 1],
              [x * -0.05, -0.55, 0.9],
            ]
          : across
            ? [
                [x * 0.75, -0.05, 0.6],
                [x * 0.7, 0.05, 0.6],
              ]
            : [
                [x * -0.1, 0.02, 1],
                [x * -0.12, 0.06, 1],
              ];
      upper = mix(upper, to[0], h);
      lower = mix(lower, to[1], h);
    }
    if (kick) {
      upper = mix(upper, [x * 0.8, -0.45, -0.1], kick);
      lower = mix(lower, [x * 0.2, 0.3, 0.8], kick);
    }
    upper = mix(upper, [x * 0.2, -0.15, 0.95], f.block);
    lower = mix(lower, [x * -0.5, 1, 0.12], f.block);
    if (clip) continue;
    aim(b, `upperarm_${s}`, `lowerarm_${s}`, upper, up);
    aim(b, `lowerarm_${s}`, `hand_${s}`, lower, up);
  }

  if (kick > 0) {
    // The knee first, and then the foot.
    const knee = ease(f.t / 0.24) * (1 - ease((f.t - 0.6) / 0.4));
    aim(b, "thigh_r", "calf_r", [-0.05, 0.12, 1], knee);
    aim(b, "calf_r", "foot_r", mix([0, -1, 0.1], [0, 0.12, 1], kick), knee);
    aim(b, "foot_r", "ball_r", [0, 0.9, 0.45], knee);
    aim(b, "thigh_l", "calf_l", [0.06, -1, 0.1], knee);
    aim(b, "calf_l", "foot_l", [0.02, -1, -0.12], knee);
  } else if (f.still > 0.01 && !clip) {
    // One foot forward, the knees a little bent; and into the blow.
    const k = f.still * up;
    const deep = 0.12 * f.block + 0.16 * hit;
    aim(b, "thigh_l", "calf_l", [0.14, -1, 0.34 + deep], k);
    aim(b, "calf_l", "foot_l", [0.05, -1, -0.16 - deep * 0.6], k);
    aim(b, "thigh_r", "calf_r", [-0.16, -1, -0.12 - deep * 0.6], k);
    aim(b, "calf_r", "foot_r", [-0.06, -1, -0.42 - deep], k);
    b.model.position.y -= (0.035 + 0.12 * deep) * k;
  }
}
