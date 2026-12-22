import { AQUEDUCTS } from "../data/city";
import type { Builder } from "../kit/builder";
import { T } from "../kit/templates";
import { groundAt } from "../world/heightfield";

/** Length of one arch, pier to pier. */
const BAY = 6;

/**
 * The aqueducts, on arches as tall as the ground demands. Built in world
 * coordinates. Where the land rises to the channel, the water goes
 * underground and the arches stop.
 */
export function aqueducts(b: Builder) {
  for (const a of AQUEDUCTS) {
    const pts = a.points;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const level0 = groundAt(first[0], first[1]) + a.rise0;
    const level1 = groundAt(last[0], last[1]) + a.rise1;
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }

    let walked = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1];
      const [bx, bz] = pts[i];
      const len = Math.hypot(bx - ax, bz - az);
      const rot = Math.atan2(bz - az, bx - ax);
      const n = Math.max(1, Math.round(len / BAY));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        const level = level0 + (level1 - level0) * ((walked + len * t) / total);
        const ground = groundAt(x, z);
        if (ground > level - 4) continue;
        // Quantise heights so arch shapes are shared between bays.
        const h = Math.ceil(level - ground + 2);
        const w = len / n + 0.05;
        const open = h - 5 >= 4 ? [{ x: 0, w: w * 0.62, h: h - 5 }] : [];
        b.add(
          "tufa",
          T.arcade(Math.round(w * 10) / 10, h, 3, open),
          x,
          level - h,
          z,
          rot,
        );
        b.box("tufa", x, level, z, w, 2.2, 3.6, rot);
      }
      walked += len;
    }
  }
}
