/**
 * The boards that stand in the open about the city, on two posts: where
 * people arrive at each of the places they come to see, beside the view and
 * not in it, and on another side of the great ones. Each spot was looked for once, over the whole plan of the city:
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
  | "stables"
  | "capitol"
  | "fora"
  | "palace"
  | "gladiators"
  | "venus-roma"
  | "claudius"
  | "castra"
  | "augustus"
  | "hadrian"
  | "stadium"
  | "pompey"
  | "marcellus"
  | "balloon"
  | "aqueducts"
  | "markets";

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
  // The sights, two boards each: where one arrives, and on another side.
  { slot: "capitol", x: -177.4, z: 48.8, yaw: -0.44 },
  { slot: "capitol", x: -279, z: -161.8, yaw: -2.09 },
  { slot: "fora", x: 151.5, z: -75.3, yaw: -0.52 },
  { slot: "fora", x: -35.9, z: -427.7, yaw: -2.27 },
  { slot: "palace", x: 62.7, z: 158.4, yaw: 2.62 },
  { slot: "palace", x: -74.5, z: 360.4, yaw: -0.87 },
  { slot: "gladiators", x: 771.4, z: 241, yaw: 2.71 },
  { slot: "gladiators", x: 751.2, z: 334.1, yaw: -2.09 },
  { slot: "venus-roma", x: 405.7, z: 245.7, yaw: 1.05 },
  { slot: "venus-roma", x: 339.2, z: 107.7, yaw: -2.27 },
  { slot: "claudius", x: 623, z: 651, yaw: -1.57 },
  { slot: "claudius", x: 785.8, z: 491, yaw: 2.97 },
  { slot: "castra", x: 1481.9, z: -1276.3, yaw: -1.48 },
  { slot: "castra", x: 1396.7, z: -1564, yaw: -2.79 },
  { slot: "augustus", x: -780.4, z: -1456.1, yaw: 0.7 },
  { slot: "augustus", x: -686.4, z: -1547.6, yaw: 1.3 },
  { slot: "hadrian", x: -1511, z: -1214.5, yaw: -2.53 },
  { slot: "hadrian", x: -1643.8, z: -1141.8, yaw: 0.17 },
  { slot: "stadium", x: -1074.2, z: -677.4, yaw: 0 },
  { slot: "stadium", x: -971.3, z: -899.5, yaw: -2.09 },
  { slot: "pompey", x: -979.8, z: -233.6, yaw: -1.57 },
  { slot: "pompey", x: -823.6, z: -408.2, yaw: 1.57 },
  { slot: "marcellus", x: -501.2, z: 151.1, yaw: -2.09 },
  { slot: "marcellus", x: -538.1, z: 42.7, yaw: 2.79 },
  // A second side of the greatest: each keeps to its first board's slot.
  { slot: "colosseum-gate", x: 667.3, z: 360, yaw: -0.7 },
  { slot: "circus-gate", x: 279.4, z: 798.4, yaw: 0.52 },
  { slot: "forum", x: 217.8, z: -23.2, yaw: 1.05 },
  { slot: "pantheon", x: -613.5, z: -540.1, yaw: 0 },
  { slot: "baths", x: 762.4, z: 1509.5, yaw: 2.44 },
  { slot: "baths", x: 753.8, z: -1247.3, yaw: -1.05 },
  // Beside the balloon; under the aqueduct; and at the Subura's market,
  // the Campus's, the cattle market's and the one by Caracalla's baths.
  { slot: "balloon", x: 434.7, z: 69.2, yaw: 0.44 },
  { slot: "markets", x: 410.5, z: -439.1, yaw: 0.44 },
  { slot: "markets", x: -603.3, z: -451.8, yaw: -2.12 },
  { slot: "markets", x: -420.8, z: 679.8, yaw: 1.83 },
  { slot: "markets", x: 411.6, z: 1304.8, yaw: 1.48 },
  { slot: "aqueducts", x: 2301.3, z: 204.9, yaw: -3.05 },
  { slot: "aqueducts", x: 1509.6, z: 361.5, yaw: -2.44 },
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
