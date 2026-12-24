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
