/**
 * What the fighters wear and carry, and how a body is moved to where show.ts
 * (or a player's own bout) says a fighter is. Used by the Colosseum's show
 * and by Opponent.tsx.
 */
import { Color, Vector3 } from "three";
import { SAND } from "../landmarks/colosseumPlan";
import { restyle } from "../walk/body";
import type { Guards } from "../walk/cloth";
import { HELD, helmet, shield, shoulderPlate, weapon } from "./gear";
import { aim, type Body, blend, gait } from "./performer";
import type { Fighter, Kind, Pose } from "./show";

/** What each kind has on arms and legs, and the colour of his loincloth. */
const WEAR: Record<Kind, { cloth: Color; belt: Color; guards: Guards }> = {
  murmillo: {
    cloth: new Color("#b8a886"),
    belt: new Color("#8a6126"),
    guards: { arm: "r", left: 0.2 },
  },
  secutor: {
    cloth: new Color("#8f2f22"),
    belt: new Color("#6b4a24"),
    guards: { arm: "r", left: 0.2, metal: "iron" },
  },
  thraex: {
    cloth: new Color("#c98f3a"),
    belt: new Color("#8a6126"),
    guards: { arm: "r", left: 0.27, right: 0.27 },
  },
  retiarius: {
    cloth: new Color("#3f6a78"),
    belt: new Color("#8a6126"),
    guards: { arm: "l" },
  },
};
/** Black, browns and one fair: by the man. */
const HAIR = ["#2b1d14", "#3a2a20", "#1f1813", "#5a3f2c", "#6e4a2e"];

/** Arm and dress a body as someone else. */
export function equip(b: Body, f: Fighter) {
  if (b.as === f) return;
  b.as = f;
  for (const g of [b.weapon, b.helmet, b.shield, b.shoulder]) g.clear();
  b.weapon.add(weapon(f.kind));
  const h = helmet(f.kind);
  if (h) b.helmet.add(h);
  b.shield.add(shield(f.kind));
  if (f.kind === "retiarius") b.shoulder.add(shoulderPlate());
  const { cloth, belt, guards } = WEAR[f.kind];
  restyle(b.model.children[0], {
    cloth,
    wrap: cloth,
    belt,
    guards,
    trim: "plain",
    skin: f.skin,
    face: (f.skin * 2 + f.name.length) % 6,
    stubble: 0.8,
    // Only the net man's is seen: the others' is cropped for the helmet.
    hair:
      f.kind === "retiarius" && f.name.length % 2
        ? "Hair_Curls"
        : "Hair_Buzzed",
    hairColor: HAIR[(f.name.length + f.skin) % HAIR.length],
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
  const { kind } = b.as as Fighter;
  // The left arm carries the shield before him, higher to take a blow: the
  // forearm across behind it, or out with the net.
  const won = b.as && p.armed && p.raise > 0;
  const held = 1 - p.kneel;
  aim(b, "upperarm_l", "lowerarm_l", [0.35, -0.8 + 0.5 * p.guard, 0.6], held);
  const across = kind === "retiarius" ? -0.3 : -0.8;
  aim(b, "lowerarm_l", "hand_l", [across, 0.15 + 0.4 * p.guard, 0.6], held);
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
  p0.lerp(p1, kind === "retiarius" ? 1 : 0.95);
  b.shield.position.copy(b.model.worldToLocal(p0));
  b.shield.position.z += HELD[kind];
  // Leaning into a blow, never with his face through a tall one.
  if (kind === "murmillo" || kind === "secutor") {
    b.helmet.getWorldPosition(p1);
    const face = b.model.worldToLocal(p1).z + 0.34;
    b.shield.position.z = Math.max(b.shield.position.z, face);
  }
  b.shield.rotation.set(-0.12 * p.guard, 0.15, 0);
}
