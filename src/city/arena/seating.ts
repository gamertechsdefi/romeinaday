/** Who sits where in the stands, and in what: read by Stands.tsx. */
import { Color, Matrix4, Quaternion, Vector3 } from "three";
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
  ["#efe8da", "#f4efe4", "#e6dcc8", "#e9dfd0", "#d9c2b0"],
  ["#e8dfcc", "#ddd0b6", "#efe8da", "#c9b68f"],
  ["#b89f77", "#a68a62", "#8d6e4c", "#c9b68f", "#9c5a43"],
  ["#7d644a", "#6b7f86", "#9c4a36", "#b08a3e", "#8d6e4c", "#5f6b4a"],
].map((row) => row.map((c) => new Color(c)));

const MOST = 18_000;

/** Someone in the stands: where, and what they wear. */
export type Sitter = { m: Matrix4; c: Color };

/** The same rolls of the dice on every visit. */
export function steady(seed: number) {
  let a = seed;
  return () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
}

const up = new Vector3(0, 1, 0);
export function sitter(
  x: number,
  y: number,
  z: number,
  yaw: number,
  size: number,
  c: Color,
): Sitter {
  return {
    m: new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromAxisAngle(up, yaw),
      new Vector3(size, size, size),
    ),
    c,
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
        const size = 0.9 + roll() * 0.2;
        const yaw = Math.atan2(-nx, -nz) + (roll() - 0.5) * 0.7;
        all.push(
          sitter(
            x,
            tier.y0 + i * rise,
            z,
            yaw,
            size,
            CLOTHES[k][Math.floor(roll() * CLOTHES[k].length)],
          ),
        );
      }
    }
  }
  return shuffle(all, roll).slice(0, MOST);
}
