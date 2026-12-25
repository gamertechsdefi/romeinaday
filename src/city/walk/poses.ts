/** Holding things there are no clips for: reins, an oar, a shield, a rod.
 * Set by hand after the clips have played, and over them. */
import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import { aim } from "./aim";

type Body = { model: Object3D; bone: Record<string, Object3D> };
const at = new Vector3();

/** Braced in a chariot, the reins round the waist and in both hands. */
export function reins(b: Body, lean: number, side: number) {
  b.model.rotation.x += lean;
  b.model.rotation.z = side;
  b.model.updateMatrixWorld(true);
  for (const [s, x] of [
    ["l", 1],
    ["r", -1],
  ] as const) {
    aim(b, `upperarm_${s}`, `lowerarm_${s}`, [x * 0.22, -0.75, 0.6], 1);
    aim(b, `lowerarm_${s}`, `hand_${s}`, [x * -0.35, 0.05, 1], 1);
    aim(b, `thigh_${s}`, `calf_${s}`, [x * 0.16, -1, 0.12], 1);
    aim(b, `calf_${s}`, `foot_${s}`, [x * 0.1, -1, -0.16], 1);
  }
}

/** At the long oar over the stern, swinging it from side to side. */
export function oar(b: Body, round: number, going: number) {
  const swing = Math.sin(round) * 0.32 * going;
  b.model.rotation.y = 0.25 + swing * 0.5;
  b.model.rotation.x += 0.06 + 0.05 * going * Math.cos(round);
  b.model.updateMatrixWorld(true);
  aim(b, "upperarm_l", "lowerarm_l", [0.1 + swing, -0.45, 0.9], 1);
  aim(b, "lowerarm_l", "hand_l", [-0.35 + swing, 0.1, 0.8], 1);
  aim(b, "upperarm_r", "lowerarm_r", [-0.25 + swing, -0.7, 0.65], 1);
  aim(b, "lowerarm_r", "hand_r", [0.25 + swing, 0.2, 0.9], 1);
  aim(b, "thigh_l", "calf_l", [0.14, -1, 0.22], 1);
  aim(b, "thigh_r", "calf_r", [-0.16, -1, -0.2], 1);
}

const WOOD = new MeshStandardMaterial({ color: "#8a5a34", roughness: 0.85 });
const RIM = new MeshStandardMaterial({
  color: "#b8863c",
  metalness: 0.65,
  roughness: 0.4,
});
const FACE = new MeshStandardMaterial({ color: "#8e2f25", roughness: 0.75 });

/** A small round shield, its face to +z. */
export function makeShield() {
  const g = new Group();
  const disc = (r: number, d: number, m: MeshStandardMaterial, z: number) => {
    const p = new Mesh(
      new CylinderGeometry(r, r, d, 28).rotateX(Math.PI / 2),
      m,
    );
    p.position.z = z;
    p.castShadow = true;
    g.add(p);
  };
  disc(0.33, 0.03, RIM, 0);
  disc(0.3, 0.04, FACE, 0.004);
  const boss = new Mesh(new SphereGeometry(0.075, 12, 8), RIM);
  boss.scale.z = 0.6;
  boss.position.z = 0.03;
  g.add(boss);
  return g;
}

const inFrame = (b: Body, bone: string) =>
  b.model.worldToLocal(b.bone[bone].getWorldPosition(at));

/** On guard, the shield on the left arm; higher to take a blow, `up` 0..1. */
export function shield(b: Body, thing: Object3D, up: number) {
  aim(b, "upperarm_l", "lowerarm_l", [0.32, -0.75 + 0.6 * up, 0.65], 1);
  aim(b, "lowerarm_l", "hand_l", [-0.35, 0.2 + 0.4 * up, 0.9], 1);
  thing.position.copy(inFrame(b, "hand_l"));
  thing.position.z += 0.07;
  thing.rotation.set(-0.15 * up, 0.12, 0);
}

/** The rod's length, and where its tip is now, in the world. */
export const ROD = { long: 3.4, tip: new Vector3() };
export function makeRod() {
  const g = new Group();
  const stick = new Mesh(
    new CylinderGeometry(0.006, 0.018, ROD.long, 6)
      .translate(0, ROD.long / 2 - 0.35, 0)
      .rotateX(Math.PI / 2),
    WOOD,
  );
  stick.castShadow = true;
  g.add(stick);
  return g;
}
/** Held out over the water, dipping when there is a fish on. */
export function rod(b: Body, thing: Object3D, dip: number) {
  aim(b, "upperarm_r", "lowerarm_r", [-0.15, -0.7, 0.6], 1);
  aim(b, "lowerarm_r", "hand_r", [0.12, 0.3, 1], 1);
  thing.position.copy(inFrame(b, "hand_r"));
  thing.rotation.set(-0.5 + dip * 0.35, 0, 0);
  thing.updateMatrixWorld(true);
  ROD.tip.set(0, 0, ROD.long - 0.35).applyMatrix4(thing.matrixWorld);
}

/* ------------------------------------------------------------- at prayer */

type Dir = readonly [number, number, number];
/** How a body is held: each side alike, x outwards. `drop` is how far the
 * hips are let down. */
type Held = {
  drop: number;
  spine: Dir;
  neck: Dir;
  thigh: Dir;
  calf: Dir;
  foot: Dir;
  upper: Dir;
  lower: Dir;
};
/** Arms folded on the breast. */
const STAND: Held = {
  drop: 0,
  spine: [0, 1, 0.02],
  neck: [0, 1, 0.45],
  thigh: [0.08, -1, 0.02],
  calf: [0.04, -1, -0.04],
  foot: [0.12, -0.45, 1],
  upper: [0.3, -1, 0.12],
  lower: [-0.95, 0.12, 0.6],
};
const BOW: Held = {
  ...STAND,
  spine: [0, 0.22, 1],
  neck: [0, 0.05, 1],
  thigh: [0.08, -1, -0.12],
  calf: [0.04, -1, 0.02],
  upper: [0.12, -1, 0.12],
  lower: [0.02, -1, -0.1],
};
const PROSTRATE: Held = {
  drop: 0.5,
  spine: [0, -0.42, 1],
  neck: [0, -0.7, 0.75],
  thigh: [0.12, -1, 0.3],
  calf: [0.02, -0.08, -1],
  foot: [0, -0.8, -0.5],
  upper: [0.55, -0.35, 0.8],
  lower: [-0.1, -0.4, 1],
};
const SIT: Held = {
  drop: 0.71,
  spine: [0, 1, 0.08],
  neck: [0, 1, 0.5],
  thigh: [0.18, -0.12, 1],
  calf: [0.02, -0.14, -1],
  foot: [0, -0.25, -1],
  upper: [0.12, -1, 0.3],
  lower: [-0.02, -0.4, 1],
};
/** On both knees, the hands together. */
const KNEEL: Held = {
  drop: 0.44,
  spine: [0, 1, 0.1],
  neck: [0, 1, 0.75],
  thigh: [0.1, -1, 0.06],
  calf: [0.02, -0.06, -1],
  foot: [0, -0.35, -1],
  upper: [0.1, -0.85, 0.5],
  lower: [-0.42, 0.75, 0.72],
};
/** The round of a prayer in the mosque, and how long each part is held, s. */
const ROUND: [Held, number][] = [
  [STAND, 5],
  [BOW, 2.6],
  [STAND, 1.4],
  [PROSTRATE, 3.2],
  [SIT, 2],
  [PROSTRATE, 3],
  [SIT, 4.5],
];
const LONG = ROUND.reduce((sum, [, s]) => sum + s, 0);
/** Going from one to the next takes this long. */
const TURN = 0.9;

/** At prayer for `t` seconds, by the custom of the house. */
export function prays(b: Body, faith: "church" | "mosque", t: number) {
  let from = STAND;
  let to = KNEEL;
  let k = Math.min(1, t / 1.1);
  if (faith === "mosque") {
    let at = t % LONG;
    let i = 0;
    while (at > ROUND[i][1]) at -= ROUND[i++][1];
    from = ROUND[(i + ROUND.length - 1) % ROUND.length][0];
    if (t < ROUND[0][1]) from = STAND;
    to = ROUND[i][0];
    k = Math.min(1, at / TURN);
  }
  k = k * k * (3 - 2 * k);
  const mix = (key: Exclude<keyof Held, "drop">, side: number) => {
    const p = from[key];
    const q = to[key];
    return [
      side * (p[0] + (q[0] - p[0]) * k),
      p[1] + (q[1] - p[1]) * k,
      p[2] + (q[2] - p[2]) * k,
    ] as const;
  };
  b.model.position.y -= from.drop + (to.drop - from.drop) * k;
  b.model.updateMatrixWorld(true);
  aim(b, "spine_01", "spine_03", mix("spine", 1), 1);
  aim(b, "neck_01", "Head", mix("neck", 1), 1);
  for (const [s, x] of [
    ["l", 1],
    ["r", -1],
  ] as const) {
    aim(b, `thigh_${s}`, `calf_${s}`, mix("thigh", x), 1);
    aim(b, `calf_${s}`, `foot_${s}`, mix("calf", x), 1);
    aim(b, `foot_${s}`, `ball_${s}`, mix("foot", x), 1);
    aim(b, `upperarm_${s}`, `lowerarm_${s}`, mix("upper", x), 1);
    aim(b, `lowerarm_${s}`, `hand_${s}`, mix("lower", x), 1);
  }
}

/** Sweeping, the broom from side to side before them. */
export function sweeps(b: Body, broom: Object3D, t: number) {
  const swing = Math.sin(t * 5.2);
  b.model.rotation.y = swing * 0.16;
  b.model.updateMatrixWorld(true);
  aim(b, "spine_01", "spine_03", [0, 1, 0.24], 1);
  aim(b, "neck_01", "Head", [0, 1, 0.6], 1);
  aim(b, "upperarm_r", "lowerarm_r", [-0.12 + swing * 0.2, -0.9, 0.45], 1);
  aim(b, "lowerarm_r", "hand_r", [0.35 + swing * 0.2, -0.25, 0.9], 1);
  aim(b, "upperarm_l", "lowerarm_l", [0.1 + swing * 0.12, -0.8, 0.55], 1);
  aim(b, "lowerarm_l", "hand_l", [-0.45 + swing * 0.1, 0.3, 0.85], 1);
  broom.position.set(swing * 0.34, 0.02, 0.68);
  broom.rotation.set(-0.26, 0, swing * 0.2);
}
