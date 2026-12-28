/** Who sits where in the stands, and in what: read by Stands.tsx. */
import { Color } from "three";
import {
  ellipseNormal,
  ellipsePoint,
  halfWidthT,
  speedAt,
  TIERS,
  VOMITORIA,
} from "../landmarks/colosseumPlan";
import { ARENA_BOX, taken } from "../xeus/place";

/** What each rank wore: togas below, plain wool above, women at the top. */
export const CLOTHES = [
  ["#ddd5c4", "#e2dccf", "#d3c8b1", "#d8ccb8", "#c9ab98", "#b8a68a"],
  ["#d3c8b1", "#c4b595", "#d9d0bd", "#b29c74", "#9a6a52", "#8b9590"],
  ["#a68e68", "#957c58", "#7f6345", "#b39f7a", "#8c4f3b", "#6f7a62"],
  ["#73593f", "#5f747d", "#8c4331", "#a07d38", "#7f6345", "#556043", "#a8705f"],
].map((row) => row.map((c) => new Color(c)));

const MOST = 18_000;
/** Feet a little before the riser, on the row below (as in walk/seats.ts). */
export const FEET_FORWARD = 0.18;

/** Someone in the stands: where their feet are, and what they wear. */
export type Sitter = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: number;
  c: Color;
  female: boolean;
  /** All else about them follows from this. */
  seed: number;
};

/** The same rolls of the dice on every visit. */
export function steady(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

/** How the feet reach the step below, from the middle of the seat. */
export type Step = { fore: number; drop: number };

/** Someone on the seat at (x, y, z), whose row faces `faces`. */
export function sitter(
  { x, y, z }: { x: number; y: number; z: number },
  faces: number,
  { fore, drop }: Step,
  c: Color,
  women: number,
  roll: () => number,
): Sitter {
  const female = roll() < women;
  return {
    x: x + Math.sin(faces) * fore,
    y: y - drop,
    z: z + Math.cos(faces) * fore,
    yaw: faces + (roll() - 0.5) * 0.5,
    size: (female ? 0.9 : 0.96) + roll() * 0.08,
    c,
    female,
    seed: roll() * 1000,
  };
}

/** In no order, so that any number of them is spread all round. */
export function shuffle(all: Sitter[], roll: () => number) {
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

export function colosseumSeats() {
  const roll = steady(7);
  const all: Sitter[] = [];
  for (const [k, tier] of TIERS.entries()) {
    const depth = (tier.o1 - tier.o0) / tier.steps;
    const rise = (tier.y1 - tier.y0) / tier.steps;
    for (let i = 1; i < tier.steps; i++) {
      const o = tier.o0 + (i + 0.45) * depth;
      const mouths = VOMITORIA.filter((v) => v.tier === tier && o < v.cut + 1);
      for (let t = 0; t < Math.PI * 2; t += 0.62 / speedAt(t, o)) {
        // Fuller below, where the player sits, than up at the back.
        if (roll() > [0.62, 0.46, 0.36, 0.34][k]) continue;
        const shut = mouths.some(
          (v) => Math.abs(t - v.t) < halfWidthT(v, o) * 1.35,
        );
        if (shut) continue;
        const [x, z] = ellipsePoint(t, o);
        if (taken(ARENA_BOX, x, z)) continue;
        const [nx, nz] = ellipseNormal(t);
        all.push(
          sitter(
            { x, y: tier.y0 + i * rise, z },
            Math.atan2(-nx, -nz),
            { fore: 0.45 * depth + FEET_FORWARD, drop: rise },
            CLOTHES[k][Math.floor(roll() * CLOTHES[k].length)],
            // By law the women sat at the top.
            [0.04, 0.08, 0.12, 0.7][k],
            roll,
          ),
        );
      }
    }
  }
  return shuffle(all, roll).slice(0, MOST);
}
