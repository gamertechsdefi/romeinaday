/** A river skiff, built in code: a planked hull, its bow at +z, with one long
 * oar over the stern. */
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
} from "three";
import { STANDS } from "./boat";

const PLANK = new MeshStandardMaterial({
  color: "#6d4a2c",
  roughness: 0.9,
  side: DoubleSide,
  flatShading: true,
});
const TRIM = new MeshStandardMaterial({ color: "#2f5470", roughness: 0.8 });
const BOARD = new MeshStandardMaterial({ color: "#8d6a42", roughness: 0.95 });
const HALF = 2.7;
const STATIONS = 13;

/** Half its width, and the height of its side, `k` -1 (stern) to 1 (bow). */
const beam = (k: number) =>
  0.72 * (1 - Math.max(0, k) ** 3.2) * (1 - 0.45 * Math.max(0, -k) ** 4) + 0.02;
const side = (k: number) => 0.42 + 0.3 * k * k * (k > 0 ? 1.25 : 0.8);
const keel = (k: number) => -0.16 + 0.34 * Math.abs(k) ** 3;

function hull() {
  const pos: number[] = [];
  const idx: number[] = [];
  const ring = 5;
  for (let i = 0; i < STATIONS; i++) {
    const k = (i / (STATIONS - 1)) * 2 - 1;
    const w = beam(k);
    const z = k * HALF;
    pos.push(-w, side(k), z, -w * 0.82, keel(k) + 0.1, z, 0, keel(k), z);
    pos.push(w * 0.82, keel(k) + 0.1, z, w, side(k), z);
    if (i === 0) continue;
    for (let j = 0; j < ring - 1; j++) {
      const a = (i - 1) * ring + j;
      const b = i * ring + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  // The flat stern.
  idx.push(0, 1, 4, 1, 3, 4, 1, 2, 3);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

let shapes: {
  hull: BufferGeometry;
  unit: BufferGeometry;
  shaft: BufferGeometry;
} | null = null;

export type Skiff = { root: Group; oar: Group };
export function makeSkiff(): Skiff {
  shapes ??= {
    hull: hull(),
    unit: new BoxGeometry(1, 1, 1),
    shaft: new CylinderGeometry(0.022, 0.03, 4.3, 6).rotateX(Math.PI / 2),
  };
  const root = new Group();
  const add = (g: BufferGeometry, m: MeshStandardMaterial, to = root) => {
    const mesh = new Mesh(g, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };
  add(shapes.hull, PLANK);
  const box = (
    m: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    to = root,
  ) => {
    const b = add((shapes as NonNullable<typeof shapes>).unit, m, to);
    b.position.set(x, y, z);
    b.scale.set(w, h, d);
    return b;
  };
  // Boards underfoot, two benches, and a painted strake along each side.
  box(BOARD, 0, STANDS - 0.07, -0.15, 1.06, 0.05, 4.1);
  box(BOARD, 0, 0.42, 0.75, 1.3, 0.05, 0.28);
  box(BOARD, 0, 0.44, 1.65, 0.9, 0.05, 0.26);
  for (const s of [-1, 1])
    for (let i = 0; i < STATIONS - 1; i++) {
      const k0 = (i / (STATIONS - 1)) * 2 - 1;
      const k1 = ((i + 1) / (STATIONS - 1)) * 2 - 1;
      const x0 = beam(k0) * s;
      const x1 = beam(k1) * s;
      const dz = (k1 - k0) * HALF;
      const b = box(
        TRIM,
        (x0 + x1) / 2,
        (side(k0) + side(k1)) / 2,
        ((k0 + k1) / 2) * HALF,
        0.05,
        0.08,
        Math.hypot(dz, x1 - x0) + 0.02,
      );
      b.rotation.set(
        -Math.atan2(side(k1) - side(k0), dz),
        Math.atan2(x1 - x0, dz),
        0,
      );
    }
  // The oar turns on a crutch at the stern.
  box(BOARD, 0.12, 0.72, -HALF + 0.12, 0.07, 0.5, 0.07);
  const oar = new Group();
  oar.position.set(0.12, 0.98, -HALF + 0.12);
  const shaft = add(shapes.shaft, BOARD, oar);
  shaft.position.z = -0.35;
  box(BOARD, 0, 0, -2.85, 0.2, 0.03, 0.95, oar);
  oar.rotation.x = -0.42;
  root.add(oar);
  return { root, oar };
}

/** Rocking on the water, the oar at `round`, going at `speed`. */
export function poseSkiff(
  s: Skiff,
  p: { x: number; z: number; yaw: number; speed: number },
  round: number | null,
  t: number,
) {
  const rock = p.x * 0.7 + t;
  s.root.position.set(p.x, 0.02 + 0.03 * Math.sin(rock * 1.1), p.z);
  s.root.rotation.set(
    0.012 * Math.sin(rock * 0.9) - 0.012 * p.speed,
    p.yaw,
    0.025 * Math.sin(rock * 1.35),
    "YXZ",
  );
  const go = Math.min(1, p.speed / 1.5);
  s.oar.rotation.y = round === null ? 0.5 : Math.sin(round) * 0.32 * go;
  s.oar.rotation.z = round === null ? 0 : Math.cos(round) * 0.7 * go;
}
