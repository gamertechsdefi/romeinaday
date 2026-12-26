/**
 * Builder: collects the parts of one monument, in a local frame, and merges
 * them into one mesh per material. A monument then costs a handful of draw
 * calls however many columns it has.
 */
import {
  BackSide,
  BufferAttribute,
  type BufferGeometry,
  DoubleSide,
  BufferGeometry as Geometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Pt } from "../lib/geo";
import { surfaced } from "../world/surface";
import { T } from "./templates";

/**
 * Drawn from both sides, since swept surfaces are open; but casting shadows
 * from back faces only, which keeps broad flat roofs and lawns free of
 * shadow acne.
 */
const material = (color: string, roughness = 0.85, metalness = 0) =>
  new MeshStandardMaterial({
    color,
    roughness,
    metalness,
    side: DoubleSide,
    shadowSide: BackSide,
  });

/** Every surface the monuments are made of. Shared by all of them. */
export const MATERIALS = {
  marble: surfaced(material("#ece5d6", 0.5), {
    pattern: "marble",
    weather: 0.2,
  }),
  travertine: surfaced(material("#d9cba9", 0.8), { pattern: "ashlar" }),
  stucco: surfaced(material("#e4d9c3", 0.85), { pattern: "plaster" }),
  tufa: surfaced(material("#ab9d7d", 0.95), { pattern: "ashlar", relief: 1.5 }),
  brick: surfaced(material("#a9694b", 0.9), { pattern: "brick" }),
  granite: surfaced(material("#8c8480", 0.55), {
    pattern: "marble",
    tone: 1.6,
  }),
  redGranite: surfaced(material("#9c6455", 0.5), {
    pattern: "marble",
    tone: 1.6,
  }),
  roof: surfaced(material("#b25a3c", 0.7), { pattern: "tegulae", lie: "roof" }),
  gilt: material("#c8a04c", 0.35, 0.75),
  bronze: material("#857c66", 0.45, 0.6),
  dark: material("#3a3129", 1),
  sand: surfaced(material("#dcc79a", 1), {
    pattern: "earth",
    lie: "flat",
    relief: 0.6,
    tone: 0.7,
  }),
  paving: surfaced(material("#d2c7b0", 0.9), { pattern: "slabs" }),
  garden: surfaced(material("#7f8d4f", 1), {
    pattern: "leaves",
    lie: "flat",
    relief: 0.4,
    tone: 0.5,
  }),
  foliage: surfaced(
    new MeshStandardMaterial({ color: "#55653a", roughness: 1 }),
    { pattern: "leaves", tone: 0.8 },
  ),
  water: material("#5d8689", 0.15, 0.1),
  // Only on New Street, and at the balloon.
  wood: material("#6e4a2e", 0.8),
  limewash: surfaced(material("#f1ebdd", 0.9), { pattern: "plaster" }),
  ochre: surfaced(material("#d8a765", 0.9), { pattern: "plaster" }),
  crimson: material("#8c2f2b", 1),
  faience: material("#2c7a86", 0.35),
};
export type MaterialKey = keyof typeof MATERIALS;

const UP = new Vector3(0, 1, 0);
const _m = new Matrix4();
const _q = new Quaternion();
const _p = new Vector3();
const _s = new Vector3();

/**
 * Cut shapes leave slivers of no width, whose normals are 0: lit, a pixel of
 * one is no number, and the bloom spreads it over the whole screen, black.
 * They face up instead.
 */
function faceSomewhere(g: BufferGeometry) {
  const n = g.attributes.normal;
  if (!n) return;
  for (let i = 0; i < n.count; i++)
    if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 1e-5)
      n.setXYZ(i, 0, 1, 0);
}

export class Builder {
  private parts = new Map<MaterialKey, BufferGeometry[]>();
  private frames: Matrix4[] = [new Matrix4()];

  private get frame() {
    return this.frames[this.frames.length - 1];
  }

  /**
   * Run `fn` in a frame moved to (x, y, z) and turned by `rot` (radians, from
   * +x towards +z: the same convention as the city plan).
   */
  at(x: number, y: number, z: number, rot: number, fn: () => void) {
    const local = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromAxisAngle(UP, -rot),
      new Vector3(1, 1, 1),
    );
    this.frames.push(this.frame.clone().multiply(local));
    try {
      fn();
    } finally {
      this.frames.pop();
    }
  }

  /** Add a copy of a template, placed, turned and scaled. */
  add(
    mat: MaterialKey,
    template: BufferGeometry,
    x = 0,
    y = 0,
    z = 0,
    rot = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ) {
    _q.setFromAxisAngle(UP, -rot);
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s).premultiply(this.frame);
    this.push(mat, template.clone().applyMatrix4(_m));
  }

  /** Box standing on y, centred on (x, z). */
  box(
    mat: MaterialKey,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rot = 0,
  ) {
    if (w <= 0 || h <= 0 || d <= 0) return;
    this.add(mat, T.box(), x, y, z, rot, w, h, d);
  }

  /** Upright cylinder standing on y. `taper` is top radius / bottom radius. */
  cyl(
    mat: MaterialKey,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    seg = 12,
    taper = 1,
  ) {
    this.add(mat, T.cyl(seg, taper), x, y, z, 0, r, h, r);
  }

  /**
   * Sweep a cross-section along a path: each profile point is
   * [distance outwards from the path, height]. `ref` gives, for a path point,
   * the point it faces away from (the centre of an arena, say).
   */
  sweep(
    mat: MaterialKey,
    path: readonly Pt[],
    closed: boolean,
    profile: readonly (readonly [number, number])[],
    ref: (x: number, z: number) => Pt = () => [0, 0],
  ) {
    const frames = pathFrames(path, closed, ref);
    const cols = frames.length + (closed ? 1 : 0);
    const rows = profile.length;
    const pos = new Float32Array(cols * rows * 3);
    for (let i = 0; i < cols; i++) {
      const f = frames[i % frames.length];
      for (let k = 0; k < rows; k++) {
        const [o, y] = profile[k];
        const j = (i * rows + k) * 3;
        pos[j] = f.x + f.nx * o;
        pos[j + 1] = y;
        pos[j + 2] = f.z + f.nz * o;
      }
    }
    const index: number[] = [];
    for (let i = 0; i < cols - 1; i++) {
      for (let k = 0; k < rows - 1; k++) {
        const a = i * rows + k;
        const c = (i + 1) * rows + k;
        index.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    const g = new Geometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setIndex(index);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    this.push(mat, flat.applyMatrix4(this.frame));
  }

  private push(mat: MaterialKey, g: BufferGeometry) {
    let list = this.parts.get(mat);
    if (!list) {
      list = [];
      this.parts.set(mat, list);
    }
    list.push(g);
  }

  /** Merge everything into a Group: one mesh per material. */
  build(name: string) {
    const group = new Group();
    group.name = name;
    for (const [mat, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      faceSomewhere(merged);
      merged.computeBoundingSphere();
      const mesh = new Mesh(merged, MATERIALS[mat]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `${name}:${mat}`;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

export type PathFrame = { x: number; z: number; nx: number; nz: number };

/** Points of a path with unit normals facing away from `ref`. */
export function pathFrames(
  path: readonly Pt[],
  closed: boolean,
  ref: (x: number, z: number) => Pt,
): PathFrame[] {
  const n = path.length;
  return path.map(([x, z], i) => {
    const prev = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const tx = next[0] - prev[0];
    const tz = next[1] - prev[1];
    const l = Math.hypot(tx, tz) || 1;
    let nx = -tz / l;
    let nz = tx / l;
    const [rx, rz] = ref(x, z);
    if (nx * (x - rx) + nz * (z - rz) < 0) {
      nx = -nx;
      nz = -nz;
    }
    return { x, z, nx, nz };
  });
}
