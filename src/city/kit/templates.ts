/**
 * Unit shapes the builder copies. All are non-indexed with only position and
 * normal attributes, so any mix of them merges into one geometry.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  SphereGeometry,
} from "three";

function prep(g: BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const key of Object.keys(n.attributes)) {
    if (key !== "position" && key !== "normal") n.deleteAttribute(key);
  }
  if (!n.attributes.normal) n.computeVertexNormals();
  return n;
}

const cache = new Map<string, BufferGeometry>();
function cached(key: string, make: () => BufferGeometry) {
  let g = cache.get(key);
  if (!g) {
    g = prep(make());
    cache.set(key, g);
  }
  return g;
}

/** An opening in an arcade wall: centred at x, w wide, h tall to the crown. */
export type Opening = { x: number; w: number; h: number };

export const T = {
  /** 1 × 1 × 1, standing on y = 0. */
  box: () => cached("box", () => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),

  /** Radius 1, height 1, standing on y = 0. */
  cyl: (seg: number, taper: number) =>
    cached(`cyl${seg}:${taper}`, () =>
      new CylinderGeometry(taper, 1, 1, seg).translate(0, 0.5, 0),
    ),

  /** Radius 1, height 1, standing on y = 0. */
  cone: (seg: number) =>
    cached(`cone${seg}`, () =>
      new ConeGeometry(1, 1, seg).translate(0, 0.5, 0),
    ),

  /** Radius 1, rising from y = 0 to 1. */
  dome: (seg = 24) =>
    cached(
      `dome${seg}`,
      () => new SphereGeometry(1, seg, seg / 2, 0, Math.PI * 2, 0, Math.PI / 2),
    ),

  /** Radius 1, about the origin. */
  ball: (seg = 12) =>
    cached(`ball${seg}`, () => new SphereGeometry(1, seg, seg / 2)),

  /** A new moon, radius 1, its horns up, facing z. */
  crescent: () =>
    cached("crescent", () => {
      const s = new Shape();
      const gap = 0.62;
      s.absarc(0, 0, 1, Math.PI / 2 - gap, Math.PI / 2 + gap, true);
      // Back along a smaller circle through the same two horns.
      const hx = Math.sin(gap);
      const hy = Math.cos(gap);
      const up = 0.32;
      const from = Math.atan2(hy - up, -hx);
      const to = Math.atan2(hy - up, hx);
      s.absarc(0, up, Math.hypot(hx, hy - up), from, to + Math.PI * 2, false);
      return new ExtrudeGeometry(s, {
        depth: 0.2,
        bevelEnabled: false,
        curveSegments: 20,
      }).translate(0, 0, -0.1);
    }),

  /** Radius 1, flat, facing up. */
  disc: (seg = 48) =>
    cached(`disc${seg}`, () =>
      new CircleGeometry(1, seg).rotateX(-Math.PI / 2),
    ),

  /**
   * A barrel vault: half a cylinder along x, 1 long, spanning z -0.5..0.5,
   * rising from y = 0 to 0.5.
   */
  vault: () =>
    cached("vault", () =>
      new CylinderGeometry(0.5, 0.5, 1, 18, 1, false, 0, Math.PI).rotateZ(
        Math.PI / 2,
      ),
    ),

  /**
   * A triangular prism: base 1 wide (x) at y = 0, ridge at y = 1, running
   * 1 long along z. Roofs and pediments.
   */
  prism: () =>
    cached("prism", () => {
      const L = [-0.5, 0, -0.5];
      const R = [0.5, 0, -0.5];
      const T = [0, 1, -0.5];
      const L2 = [-0.5, 0, 0.5];
      const R2 = [0.5, 0, 0.5];
      const T2 = [0, 1, 0.5];
      const tris = [
        // ends
        L,
        T,
        R,
        L2,
        R2,
        T2,
        // slopes
        L,
        L2,
        T2,
        L,
        T2,
        T,
        R,
        T,
        T2,
        R,
        T2,
        R2,
        // underside
        L,
        R,
        R2,
        L,
        R2,
        L2,
      ];
      const g = new BufferGeometry();
      g.setAttribute(
        "position",
        new BufferAttribute(new Float32Array(tris.flat()), 3),
      );
      g.computeVertexNormals();
      return g;
    }),

  /**
   * A wall w wide, h tall and d thick (centred on z = 0), standing on y = 0,
   * pierced by round-headed openings from the ground up.
   */
  arcade: (w: number, h: number, d: number, openings: readonly Opening[]) =>
    cached(
      `arc${w.toFixed(2)}:${h.toFixed(2)}:${d}:${openings
        .map((o) => `${o.x},${o.w},${o.h}`)
        .join(";")}`,
      () => {
        const s = new Shape();
        s.moveTo(-w / 2, 0);
        for (const o of [...openings].sort((a, b) => a.x - b.x)) {
          const r = o.w / 2;
          s.lineTo(o.x - r, 0);
          s.lineTo(o.x - r, o.h - r);
          s.absarc(o.x, o.h - r, r, Math.PI, 0, true);
          s.lineTo(o.x + r, 0);
        }
        s.lineTo(w / 2, 0);
        s.lineTo(w / 2, h);
        s.lineTo(-w / 2, h);
        s.lineTo(-w / 2, 0);
        return new ExtrudeGeometry(s, {
          depth: d,
          bevelEnabled: false,
          curveSegments: 6,
        }).translate(0, 0, -d / 2);
      },
    ),
};
