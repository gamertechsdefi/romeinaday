/**
 * Building Xeus out of flat facets, each painted one plain colour, the way
 * his portrait is: the shadows are part of the paint, chosen by which way a
 * facet looks, and stay put when he turns or the sun moves.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type Matrix4,
  Vector3,
} from "three";

export type P = readonly [number, number, number];
/** From the darkest shadow to the brightest light. */
export type Ramp = readonly string[];
export type Paint = string | Ramp;

/** Where the light of the portrait comes from: before him and above. */
const LIGHT = new Vector3(0, 0.62, 0.78).normalize();

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const n = new Vector3();
const e = new Vector3();
const colour = new Color();

export class Clay {
  private pos: number[] = [];
  private col: number[] = [];
  private frames: Matrix4[] = [];

  /** Everything made within is moved by `m`. */
  at(m: Matrix4, make: () => void) {
    this.frames.push(m);
    make();
    this.frames.pop();
    return this;
  }

  tri(p: P, q: P, r: P, paint: Paint) {
    a.set(...p);
    b.set(...q);
    c.set(...r);
    for (let i = this.frames.length - 1; i >= 0; i--)
      for (const v of [a, b, c]) v.applyMatrix4(this.frames[i]);
    n.subVectors(b, a).cross(e.subVectors(c, a));
    if (n.lengthSq() < 1e-14) return;
    n.normalize();
    let flat = paint;
    if (typeof flat !== "string") {
      const lit = (n.dot(LIGHT) + 0.55) / 1.45;
      const k = Math.floor(Math.max(0, Math.min(0.999, lit)) * flat.length);
      flat = flat[k];
    }
    colour.set(flat);
    for (const v of [a, b, c]) {
      this.pos.push(v.x, v.y, v.z);
      this.col.push(colour.r, colour.g, colour.b);
    }
  }

  quad(p: P, q: P, r: P, s: P, paint: Paint) {
    this.tri(p, q, r, paint);
    this.tri(p, r, s, paint);
  }

  /** A skin over rings of as many points each, given from the top down. */
  loft(
    rings: readonly (readonly P[])[],
    paint: Paint | ((ring: number, k: number) => Paint),
    closed = true,
  ) {
    for (let i = 0; i < rings.length - 1; i++) {
      const up = rings[i];
      const low = rings[i + 1];
      const most = closed ? up.length : up.length - 1;
      for (let k = 0; k < most; k++) {
        const j = (k + 1) % up.length;
        this.quad(
          up[k],
          low[k],
          low[j],
          up[j],
          typeof paint === "function" ? paint(i, k) : paint,
        );
      }
    }
  }

  /** A rope or a limb along `path`, `r` thick at each point, ends closed. */
  tube(
    path: readonly P[],
    r: number | readonly number[],
    paint: Paint | ((ring: number, k: number) => Paint),
    sides = 5,
    wide = 1,
  ) {
    const ahead = new Vector3();
    const across = new Vector3();
    const over = new Vector3();
    const rings = path.map((p, i): P[] => {
      const from = path[Math.max(0, i - 1)];
      const to = path[Math.min(path.length - 1, i + 1)];
      ahead.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
      across.set(1, 0, 0);
      if (Math.abs(ahead.x) > 0.8) across.set(0, 0, 1);
      across.addScaledVector(ahead, -across.dot(ahead)).normalize();
      over.crossVectors(ahead, across);
      const size = typeof r === "number" ? r : r[i];
      return Array.from({ length: sides }, (_, k): P => {
        const t = (k / sides) * Math.PI * 2;
        const u = Math.cos(t) * size * wide;
        const v = Math.sin(t) * size;
        return [
          p[0] + across.x * u + over.x * v,
          p[1] + across.y * u + over.y * v,
          p[2] + across.z * u + over.z * v,
        ];
      });
    });
    const ends = [
      rings[0].map(() => path[0]),
      ...rings,
      rings[0].map(() => path[path.length - 1]),
    ];
    this.loft(
      ends.map((ring) => [...ring].reverse()),
      typeof paint === "function"
        ? (i, k) => paint(Math.min(path.length - 2, Math.max(0, i - 1)), k)
        : paint,
    );
  }

  /** A box by the middle of its foot. */
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: Paint,
  ) {
    const ring = (yy: number): P[] => [
      [x - w / 2, yy, z + d / 2],
      [x + w / 2, yy, z + d / 2],
      [x + w / 2, yy, z - d / 2],
      [x - w / 2, yy, z - d / 2],
    ];
    const top = ring(y + h);
    const low = ring(y);
    this.loft([top, low], paint);
    this.quad(top[0], top[1], top[2], top[3], paint);
    this.quad(low[3], low[2], low[1], low[0], paint);
  }

  /** `normals` for things lit by the sun; painted ones need none. */
  geometry(normals = false) {
    const g = new BufferGeometry();
    g.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(this.pos), 3),
    );
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.col), 3));
    if (normals) g.computeVertexNormals();
    return g;
  }
}
