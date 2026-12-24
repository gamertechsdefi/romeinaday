/**
 * Landings on the Tiber: short timber jetties where skiffs are let by the day,
 * and where one can fish. No three.js scene: the server reads it too.
 */
import { QUAY, QUAY_INNER, QUAY_TOP } from "../people/quay";
import { groundAt, riverDistanceAt, tiberCurve } from "../world/heightfield";

export type Landing = {
  id: string;
  name: string;
  /** The jetty's end, over the water; its middle line runs back to the bank. */
  x: number;
  z: number;
  /** Which way it points: out over the river. */
  yaw: number;
  /** From the end back to dry ground, metres; 0 at the edge of a quay. */
  long: number;
  /** How high one stands on it. */
  top: number;
};

export const DECK = { w: 3, top: 0.95 };
/** A skiff's middle lies this far to the side of the jetty's end. */
const BESIDE = 2.9;

/** Along the modelled river (0 to 1), and which bank: 1 is left of its flow. */
const WANTED: [id: string, name: string, at: number, side: 1 | -1][] = [
  ["campus", "The landing on the Campus Martius", 0.485, 1],
  ["trastevere", "The landing in Trastevere", 0.56, -1],
];

let made: Landing[] | null = null;
export function landings(): Landing[] {
  if (made) return made;
  made = WANTED.flatMap(([id, name, near, side]) => {
    // Where the bank comes up gently, as near there as can be.
    for (let k = 0; k < 40; k++) {
      const at = near + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.0022;
      const p = tiberCurve.getPointAt(at);
      const t = tiberCurve.getTangentAt(at).setY(0).normalize();
      const nx = t.z * side;
      const nz = -t.x * side;
      const y = (d: number) => groundAt(p.x + nx * d, p.z + nz * d);
      let shore = 30;
      while (shore < 90 && y(shore) < 0.8) shore += 0.5;
      if (shore >= 90 || y(shore + 6) > 3.6 || y(shore + 12) > 5.5) continue;
      if (y(shore + 3) < 0.7) continue;
      let end = shore;
      while (end > 20 && y(end) > -1.9) end -= 0.5;
      const long = shore + 1.5 - end;
      if (long > 22) continue;
      return [
        {
          id,
          name,
          x: p.x + nx * end,
          z: p.z + nz * end,
          yaw: Math.atan2(-nx, -nz),
          long,
          top: DECK.top,
        },
      ];
    }
    return [];
  });
  made.push({
    id: "emporium",
    name: "The boatman at the Emporium",
    ...quayEdge(EMPORIUM),
    long: 0,
    top: QUAY_TOP,
  });
  return made;
}

/** The edge of the Emporium's quay, `at` along it (0 to 1). */
export function quayEdge(at: number) {
  const q = QUAY[Math.round(at * (QUAY.length - 1))];
  return {
    x: q.x + q.nx * QUAY_INNER,
    z: q.z + q.nz * QUAY_INNER,
    yaw: Math.atan2(-q.nx, -q.nz),
  };
}
/** Between two of the barges tied up there. */
const EMPORIUM = 10 / 16;

/** A place by a landing: `out` over the water past its end, `right` of it. */
export function byLanding(l: Landing, out: number, right: number) {
  return {
    x: l.x + Math.sin(l.yaw) * out - Math.cos(l.yaw) * right,
    z: l.z + Math.cos(l.yaw) * out + Math.sin(l.yaw) * right,
  };
}
/** The jetties to stand on, as boxes: there before they are drawn, for those
 * who travel to one. */
export const jetties = () =>
  landings()
    .filter((l) => l.long > 0)
    .map((l) => ({
      at: { ...byLanding(l, -l.long / 2, 0), y: -3, yaw: l.yaw },
      size: { w: DECK.w, h: 3 + DECK.top, d: l.long },
    }));
export const mooring = (l: Landing, side: 1 | -1 = 1) =>
  l.long > 0
    ? { ...byLanding(l, -2.4, BESIDE * side), yaw: l.yaw }
    : // Along the quay's face.
      { ...byLanding(l, 1.5, 4 * side - 2), yaw: l.yaw + Math.PI / 2 };

/** Deep enough for a skiff, and in the river. */
export const floats = (x: number, z: number) =>
  riverDistanceAt(x, z) < 60 && groundAt(x, z) < -0.55;
