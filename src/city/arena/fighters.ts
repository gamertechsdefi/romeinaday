/**
 * What the fighters wear and carry, and how a body is moved to where show.ts
 * (or a player's own bout) says a fighter is. Used by the Colosseum's show
 * and by Opponent.tsx.
 */
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { SAND } from "../landmarks/colosseumPlan";
import { restyle } from "../walk/body";
import { aim, type Body, blend, gait, group, piece } from "./performer";
import type { Fighter, Kind, Pose } from "./show";

/* ------------------------------------------------------------- the gear */

export const METAL = {
  iron: new MeshStandardMaterial({
    color: "#aeb0ae",
    metalness: 0.75,
    roughness: 0.35,
  }),
  bronze: new MeshStandardMaterial({
    color: "#b8863c",
    metalness: 0.7,
    roughness: 0.38,
  }),
  wood: new MeshStandardMaterial({ color: "#7a5636", roughness: 0.9 }),
  red: new MeshStandardMaterial({ color: "#9c2f22", roughness: 0.75 }),
  blue: new MeshStandardMaterial({ color: "#2f5470", roughness: 0.75 }),
  net: new MeshStandardMaterial({
    color: "#cbb98f",
    roughness: 1,
    wireframe: true,
  }),
};

/** In the hand, the blade runs along +z. */
function weapon(kind: Kind) {
  if (kind === "retiarius") {
    const shaft = new CylinderGeometry(0.018, 0.018, 1.9, 6).rotateX(
      Math.PI / 2,
    );
    const tine = new CylinderGeometry(0.002, 0.012, 0.26, 5).rotateX(
      Math.PI / 2,
    );
    return group(
      piece(shaft, METAL.wood, 0, 0, 0.25),
      piece(new BoxGeometry(0.2, 0.02, 0.03), METAL.iron, 0, 0, 1.2),
      ...[-0.09, 0, 0.09].map((x) => piece(tine, METAL.iron, x, 0, 1.33)),
    );
  }
  const long = kind === "thraex" ? 0.4 : 0.52;
  return group(
    piece(new BoxGeometry(0.05, 0.014, long), METAL.iron, 0, 0, 0.1 + long / 2),
    piece(new BoxGeometry(0.12, 0.03, 0.03), METAL.bronze, 0, 0, 0.08),
    piece(new BoxGeometry(0.03, 0.03, 0.16), METAL.wood),
  );
}

/** Worn on the head, centred on the skull. */
function helmet(kind: Kind) {
  if (kind === "retiarius") return null;
  const dome = new SphereGeometry(0.15, 18, 12);
  const metal = kind === "secutor" ? METAL.iron : METAL.bronze;
  const g = group(piece(dome.scale(0.92, 1.12, 1.05), metal));
  // Eye holes.
  for (const x of [-0.05, 0.05])
    g.add(
      piece(
        new SphereGeometry(0.02, 8, 6),
        new MeshStandardMaterial({ color: "#14100c" }),
        x,
        0.02,
        0.145,
      ),
    );
  if (kind === "secutor")
    // Smooth, with a low fin: nothing for the net to catch.
    g.add(piece(new BoxGeometry(0.012, 0.09, 0.26), metal, 0, 0.16, 0));
  else {
    g.add(
      piece(
        new CylinderGeometry(0.24, 0.25, 0.012, 20),
        metal,
        0,
        kind === "murmillo" ? 0.06 : 0.08,
        0.01,
      ),
      piece(
        new BoxGeometry(0.03, 0.16, 0.32),
        kind === "murmillo" ? METAL.red : METAL.blue,
        0,
        0.22,
        -0.01,
      ),
    );
  }
  return g;
}

/** On the left arm, its face to +z. */
function shield(kind: Kind) {
  if (kind === "retiarius")
    return piece(new SphereGeometry(0.2, 9, 7).scale(1, 1.3, 0.5), METAL.net);
  if (kind === "thraex")
    return group(
      piece(new BoxGeometry(0.5, 0.52, 0.03), METAL.blue),
      piece(
        new SphereGeometry(0.07, 10, 8).scale(1, 1, 0.6),
        METAL.bronze,
        0,
        0,
        0.02,
      ),
    );
  // The tall curved shield: a slice of a cylinder.
  const board = new CylinderGeometry(
    0.5,
    0.5,
    0.98,
    14,
    1,
    true,
    -0.62,
    1.24,
  ).translate(0, 0, -0.42);
  const face = (kind === "secutor" ? METAL.blue : METAL.red).clone();
  face.side = 2;
  return group(
    piece(board, face),
    piece(new BoxGeometry(0.03, 0.9, 0.02), METAL.bronze, 0, 0, 0.09),
    piece(
      new SphereGeometry(0.08, 10, 8).scale(1, 1.2, 0.6),
      METAL.bronze,
      0,
      0,
      0.09,
    ),
  );
}

/** Arm and dress a body as someone else. */
export function equip(b: Body, f: Fighter) {
  if (b.as === f) return;
  b.as = f;
  for (const g of [b.weapon, b.helmet, b.shield]) g.clear();
  b.weapon.add(weapon(f.kind));
  const h = helmet(f.kind);
  if (h) b.helmet.add(h);
  b.shield.add(shield(f.kind));
  restyle(b.model.children[0], {
    cloth: new Color("#efe8da"),
    skin: f.skin,
    face: (f.skin * 2 + f.kind.length) % 6,
    stubble: 0.8,
    hair: "Hair_Buzzed",
    hairColor: "#2b1d14",
    beard: f.kind === "retiarius",
    bare: true,
  });
}

const p0 = new Vector3();
const p1 = new Vector3();

export function drive(b: Body, p: Pose, dt: number) {
  const { walk, jog, rest } = gait(p.speed);
  blend(b, "legs", { walk, jog, guard: rest }, dt, p.speed);
  // The stroke is set to its moment, so everyone sees the blow land then.
  const hit = p.stroke !== null && p.armed;
  if (hit) {
    for (const a of [b.arms.strike, b.legs.strike]) {
      a.paused = true;
      a.time = Math.min(p.stroke ?? 0, a.getClip().duration - 0.01);
    }
  }
  blend(
    b,
    "arms",
    hit ? { strike: 1 } : jog > 0.5 ? { jog: 1 } : { guard: 1 },
    dt,
    p.speed,
  );
  b.mixer.update(dt);

  b.model.position.set(p.x, SAND - 0.45 * p.kneel, p.z);
  // Knocked back: the whole body leans away.
  b.model.rotation.set(-0.22 * p.struck, p.yaw, 0, "YXZ");
  b.model.updateMatrixWorld(true);

  // On one knee.
  aim(b, "thigh_l", "calf_l", [0.12, 0.02, 1], p.kneel);
  aim(b, "calf_l", "foot_l", [0, -1, 0.02], p.kneel);
  aim(b, "thigh_r", "calf_r", [-0.08, -1, 0.05], p.kneel);
  aim(b, "calf_r", "foot_r", [0, -0.12, -1], p.kneel);
  // The left arm carries the shield before him, higher to take a blow.
  const won = b.as && p.armed && p.raise > 0;
  const held = 1 - p.kneel;
  aim(b, "upperarm_l", "lowerarm_l", [0.35, -0.8 + 0.5 * p.guard, 0.6], held);
  aim(b, "lowerarm_l", "hand_l", [-0.3, 0.15 + 0.4 * p.guard, 0.9], held);
  if (won) {
    aim(b, "upperarm_r", "lowerarm_r", [-0.35, 1, 0.1], p.raise);
    aim(b, "lowerarm_r", "hand_r", [-0.05, 1, 0.1], p.raise);
  } else if (p.raise > 0) {
    aim(b, "upperarm_l", "lowerarm_l", [0.3, 1, 0.25], p.raise);
    aim(b, "lowerarm_l", "hand_l", [0, 1, 0.15], p.raise);
  }

  b.weapon.visible = p.armed;
  b.shield.visible = p.kneel < 0.3 && p.armed;
  // Beside the forearm, its face the way he faces.
  b.bone.lowerarm_l.getWorldPosition(p0);
  b.bone.hand_l.getWorldPosition(p1);
  p0.lerp(p1, 0.7);
  b.shield.position.copy(b.model.worldToLocal(p0));
  b.shield.position.z += 0.1;
  b.shield.rotation.set(-0.12 * p.guard, 0.15, 0);
}
