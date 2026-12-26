/**
 * The boards that stand in the open about the city, on two posts: one where
 * people arrive at each of the places they come to see, beside the view and
 * not in it. Each spot was looked for once, over the whole plan of the city:
 * clear of houses, monuments, roads, stalls and the crowd's own walks. No
 * three.js.
 */
import type { AdSize } from "./plan";

/** The picture, metres (16:9), its lower edge, and how thick it all is. */
export const PICTURE = { w: 6.4, h: 3.6, y: 1.25, deep: 0.24 };
export const HOARDING_SIZE: AdSize = "16x9";

export type HoardingSlot =
  | "colosseum-gate"
  | "circus-gate"
  | "forum"
  | "pantheon"
  | "baths"
  | "swim"
  | "emporium"
  | "stables";

export type Hoarding = {
  slot: HoardingSlot;
  x: number;
  z: number;
  /** The way the picture looks, radians (0 is along +z). */
  yaw: number;
};

export const HOARDINGS: readonly Hoarding[] = [
  // On the Sacred Way, where the walk begins.
  { slot: "colosseum-gate", x: 454.6, z: 204.8, yaw: 1.39 },
  // Before the arcade, where one is let in.
  { slot: "circus-gate", x: -45.7, z: 784.1, yaw: -0.56 },
  { slot: "forum", x: -16.6, z: 82.2, yaw: -1.43 },
  { slot: "pantheon", x: -766.6, z: -738.4, yaw: -2.23 },
  // Caracalla's, and Diocletian's.
  { slot: "baths", x: 435.4, z: 1614.3, yaw: -0.6 },
  { slot: "baths", x: 871.7, z: -999.8, yaw: -0.92 },
  // Past the jetty, whose foot has to be left clear.
  { slot: "swim", x: -955, z: 32.2, yaw: -2.87 },
  { slot: "emporium", x: -817.9, z: 1478.2, yaw: -2.01 },
  // By the Circus, on the Campus, at the Emporium, by Caracalla's baths. The
  // one by the Colosseum has the board there to look at.
  { slot: "stables", x: -32.6, z: 808.9, yaw: -0.4 },
  { slot: "stables", x: -785.1, z: -547.5, yaw: 0.25 },
  { slot: "stables", x: -767.6, z: 1439.4, yaw: 1.38 },
  { slot: "stables", x: 494.1, z: 1286.8, yaw: 2.53 },
];

/** The board someone at (x, z) stands before, if any. */
export function hoardingAt(x: number, z: number) {
  return (
    HOARDINGS.find((h) => {
      const dx = x - h.x;
      const dz = z - h.z;
      const s = Math.sin(h.yaw);
      const c = Math.cos(h.yaw);
      const out = dx * s + dz * c;
      return (
        out > 0.2 && out < 5.5 && Math.abs(dx * c - dz * s) < PICTURE.w / 2
      );
    }) ?? null
  );
}
