/** Bare-handed fighting, posed by hand over whatever the clips are doing. */
import { aim } from "./aim";

type Body = Parameters<typeof aim>[0];
const SIDES = [
  ["l", 1],
  ["r", -1],
] as const;

/** Seconds a punch takes. */
export const PUNCH_S = 0.42;

/**
 * Fists up by share `guard`, and one of them thrown: `t` runs 0..1 through
 * the punch, with the left hand or the right.
 */
export function fists(b: Body, guard: number, t: number, left: boolean) {
  if (guard < 0.01) return;
  b.model.updateMatrixWorld(true);
  // Out fast, back slower.
  const out = t <= 0 || t >= 1 ? 0 : t < 0.35 ? t / 0.35 : (1 - t) / 0.65;
  const reach = out * out * (3 - 2 * out);
  aim(b, "spine_01", "spine_03", [0, 1, 0.12 + 0.22 * reach], guard);
  for (const [s, x] of SIDES) {
    const k = (s === "l") === left ? reach : 0;
    const mix = (a: number, c: number) => a + (c - a) * k;
    aim(
      b,
      `upperarm_${s}`,
      `lowerarm_${s}`,
      [x * mix(0.35, -0.1), mix(-0.85, 0.02), mix(0.45, 1)],
      guard,
    );
    aim(
      b,
      `lowerarm_${s}`,
      `hand_${s}`,
      [x * mix(-0.35, -0.12), mix(0.8, 0.06), mix(0.6, 1)],
      guard,
    );
  }
}
