/**
 * The boards round the sand of the Colosseum, on the arena wall under the
 * podium: two between each pair of gates, all showing the same picture. No
 * three.js. Frame and (t, o) as in landmarks/colosseumPlan.ts.
 */
import type { AdSize } from "../artifact/plan";
import {
  ARENA_A,
  GATES,
  locate,
  PODIUM,
  SAND,
  speedAt,
} from "../landmarks/colosseumPlan";
import { fromArena, toLocal } from "./place";

export const WALL_SLOT: { id: string; size: AdSize } = {
  id: "colosseum-wall",
  size: "8x1",
};
/** Each panel, metres (8:1), and how far in front of the marble it hangs. */
export const PANEL = { w: 24, h: 3, out: 0.12 };
/** Its lower edge: the panel is in the middle of the wall. */
export const PANEL_Y = SAND + (PODIUM.y - SAND - PANEL.h) / 2;

/** Points along a panel; it bends with the wall. */
export const COLUMNS = 25;

/** From t, `metres` along the wall at the panels' face. */
function along(t: number, metres: number) {
  const n = 40;
  let at = t;
  for (let i = 0; i < n; i++) at += metres / n / speedAt(at, -PANEL.out);
  return at;
}

/** Each panel as the t of its columns, left to right seen from the sand. */
export const PANELS: number[][] = GATES.flatMap((gate, i) => {
  const next = GATES[(i + 1) % GATES.length];
  const end = next.t + (next.t <= gate.t ? Math.PI * 2 : 0);
  const from = along(gate.t, gate.width / 2);
  const to = along(end, -next.width / 2);
  let room = 0;
  const n = 200;
  for (let k = 0; k < n; k++)
    room +=
      (speedAt(from + ((to - from) * (k + 0.5)) / n, -PANEL.out) *
        (to - from)) /
      n;
  // The same gap at either end and between the two.
  const gap = (room - 2 * PANEL.w) / 3;
  return [0, 1].map((k) => {
    const left = along(from, gap + k * (PANEL.w + gap));
    return Array.from({ length: COLUMNS }, (_, c) =>
      along(left, (PANEL.w * c) / (COLUMNS - 1)),
    );
  });
});

/** Close before a panel, on the sand, a point of the city. */
export function onWall(x: number, z: number) {
  if (fromArena(x, z) > ARENA_A) return false;
  const p = locate(...toLocal(x, z));
  const t = p.t < 0 ? p.t + Math.PI * 2 : p.t;
  return (
    p.o > -2.2 && p.o < 0 && PANELS.some((q) => t > q[0] && t < q[q.length - 1])
  );
}
