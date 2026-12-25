/**
 * Every saddle horse in view (the player's, other riders', those at the
 * stables), drawn together: four draws whatever their number. Whoever has a
 * horse to show puts it here each frame, and drops it when done.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeHorses } from "../circus/horses";
import { HORSE_BODY, stands } from "../walk/contact";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";

/** The player's, ten others', five of the watch's, four riders', three
 * stables' of three, and those tied up in the street. */
const MOST = 44;

const CLOTH = new Color("#8e3b2a");
const FRINGE = new Color("#d2a24a");
const LEATHER = new Color("#3b2618");

function painted(pos: number[], index: number[], c: Color) {
  const g = new BufferGeometry();
  const n = pos.length / 3;
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  const colours = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colours, i * 3);
  g.setAttribute("color", new BufferAttribute(colours, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Cloth laid over the back between z0 and z1, hanging `down` each side. */
function cloth(z0: number, z1: number, over: number, down: number, c: Color) {
  const pos: number[] = [];
  const index: number[] = [];
  const ALONG = 5;
  const ROUND = 14;
  for (let i = 0; i <= ALONG; i++) {
    const z = z0 + ((z1 - z0) * i) / ALONG;
    // The horse's own girth there (circus/horses.ts), and a little more.
    const t = (z + 0.25) / 0.35;
    const y = 1.14 - 0.03 * t;
    const rx = 0.262 + 0.012 * t + over;
    const ry = 0.29 + 0.03 * t + over;
    for (let k = 0; k <= ROUND; k++) {
      const a = -down + ((Math.PI + 2 * down) * k) / ROUND;
      pos.push(Math.cos(a) * rx, y + Math.sin(a) * ry, z);
      if (i === 0 || k === 0) continue;
      const q = i * (ROUND + 1) + k;
      const p = q - ROUND - 1;
      index.push(p - 1, p, q - 1, p, q, q - 1);
    }
  }
  return painted(pos, index, c);
}

/** A strap from point to point. */
function strap(points: [number, number, number][], r: number, c = LEATHER) {
  const pos: number[] = [];
  const index: number[] = [];
  const side = new Vector3();
  const along = new Vector3();
  const up = new Vector3();
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    side.set(1, 0, 0);
    if (Math.abs(along.x) > 0.9) side.set(0, 0, 1);
    up.crossVectors(along, side).normalize();
    side.crossVectors(up, along);
    for (let k = 0; k < 4; k++) {
      const s = Math.cos((k * Math.PI) / 2) * r;
      const u = Math.sin((k * Math.PI) / 2) * r;
      pos.push(
        p[0] + side.x * s + up.x * u,
        p[1] + side.y * s + up.y * u,
        p[2] + side.z * s + up.z * u,
      );
      if (i === 0) continue;
      const q = i * 4 + k;
      const n = i * 4 + ((k + 1) % 4);
      index.push(q - 4, n - 4, q, n - 4, n, q);
    }
  });
  return painted(pos, index, c);
}

/** The Roman saddle: no stirrups, but a horn at each corner to grip. */
function tack() {
  const horn = (x: number, z: number, lean: number) =>
    strap(
      [
        [x * 0.8, 1.4, z],
        [x, 1.5, z + lean * 0.4],
        [x * 1.05, 1.56, z + lean],
      ],
      0.032,
    );
  return mergeGeometries([
    cloth(-0.5, 0.24, 0.012, 0.15, CLOTH),
    cloth(-0.53, -0.49, 0.016, 0.18, FRINGE),
    cloth(0.23, 0.27, 0.016, 0.18, FRINGE),
    cloth(-0.32, 0.16, 0.035, -0.55, LEATHER),
    horn(-0.17, 0.15, -0.03),
    horn(0.17, 0.15, -0.03),
    horn(-0.17, -0.31, 0.03),
    horn(0.17, -0.31, 0.03),
    // The bridle, and the reins back to the rider's hands.
    ...[-1, 1].flatMap((s) => [
      strap(
        [
          [s * 0.04, 1.86, 1.0],
          [s * 0.085, 1.76, 1.1],
          [s * 0.062, 1.56, 1.36],
        ],
        0.009,
      ),
      strap(
        [
          [s * 0.062, 1.56, 1.36],
          [s * 0.11, 1.5, 0.95],
          [s * 0.1, 1.52, 0.6],
          [s * 0.05, 1.6, 0.3],
        ],
        0.009,
      ),
    ]),
  ]);
}

type Slot = { i: number; phase: number };

const at = new Vector3();
const spin = new Quaternion();
const lean = new Euler(0, 0, 0, "YXZ");
const one = new Vector3(1, 1, 1);
const where = new Matrix4();
const gone = new Matrix4().makeScale(0, 0, 0);

function make() {
  const horses = makeHorses(MOST);
  const saddles = new InstancedMesh(
    tack(),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: 2 }),
    MOST,
  );
  saddles.instanceMatrix.setUsage(DynamicDrawUsage);
  saddles.frustumCulled = false;
  saddles.castShadow = true;
  saddles.receiveShadow = true;
  horses.root.add(saddles);
  for (let i = 0; i < MOST; i++) {
    horses.coat(i, 0);
    horses.hide(i);
    saddles.setMatrixAt(i, gone);
  }
  const free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i);
  const slots = new Map<string, Slot>();
  horses.root.visible = false;

  return {
    root: horses.root,
    /**
     * Show the horse of `key` here, going at `speed`. Returns how far its
     * back has risen in its stride and how it tips forward, for the rider to
     * go with it.
     */
    put(
      key: string,
      p: { x: number; y: number; z: number; yaw: number; speed: number },
      coat: number,
      dt: number,
    ) {
      let s = slots.get(key);
      if (!s) {
        const i = free.pop();
        if (i === undefined) return { rise: 0, tilt: 0 };
        s = { i, phase: i * 0.37 };
        slots.set(key, s);
        horses.coat(i, coat);
      }
      const v = Math.max(0, p.speed);
      if (Math.hypot(p.x - PLAYER.x, p.z - PLAYER.z) < 10)
        stands(key, p.x, p.y, p.z, { ...HORSE_BODY, yaw: p.yaw });
      s.phase += (v * dt) / (1.5 + 0.47 * v);
      // Along the slope it stands on; level on steps and bridges.
      const sx = Math.sin(p.yaw) * 0.6;
      const sz = Math.cos(p.yaw) * 0.6;
      const fore = groundAt(p.x + sx, p.z + sz);
      const hind = groundAt(p.x - sx, p.z - sz);
      const on = Math.abs(p.y - (fore + hind) / 2) < 0.4;
      lean.set(on ? -Math.atan2(fore - hind, 1.2) : 0, p.yaw, 0);
      where.compose(at.set(p.x, p.y, p.z), spin.setFromEuler(lean), one);
      const go = v < 0.1 ? 0 : Math.min(1, 0.25 + v * 0.075);
      const gallop = Math.min(1, Math.max(0, (v - 5) / 2.5));
      const moved = horses.pose(s.i, where, s.phase, go, gallop);
      horses.body(s.i, where);
      saddles.setMatrixAt(s.i, where);
      saddles.instanceMatrix.needsUpdate = true;
      horses.done();
      horses.root.visible = true;
      moved.tilt += lean.x;
      return moved;
    },
    drop(key: string) {
      const s = slots.get(key);
      if (!s) return;
      slots.delete(key);
      free.push(s.i);
      horses.hide(s.i);
      saddles.setMatrixAt(s.i, gone);
      saddles.instanceMatrix.needsUpdate = true;
      horses.done();
      horses.root.visible = slots.size > 0;
    },
  };
}

let made: ReturnType<typeof make> | null = null;
/** Made the first time a horse is near. */
export function herd() {
  made ??= make();
  return made;
}
export const dropHorse = (key: string) => made?.drop(key);
