"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  type AnimationAction,
  AnimationMixer,
  BoxGeometry,
  CylinderGeometry,
  Group,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import type { Character } from "../life/model";
import {
  CITIZEN_FEMALE_URL,
  CITIZEN_URL,
  cullable,
  dress,
  HAIR_COLORS,
  JOG_CLIP,
  kitFor,
  type Look,
  WALK_CLIP,
  WOOL,
} from "./body";

/**
 * The walker's body: the man from body.ts, in undyed wool, played from the
 * pose the walker sets each frame.
 */
const LOOK: Look = {
  cloth: WOOL,
  skin: 1,
  hair: "Hair_SimpleParted",
  hairColor: HAIR_COLORS[0],
  beard: false,
};

/** What the walker tells the body each frame, and what it tells back. */
export type Pose = {
  /** Horizontal speed, metres per second. */
  speed: number;
  /** Off the ground: falling or jumping. */
  airborne: boolean;
  /** Wants to sit (true) or stand (false). */
  sit: boolean;
  /** Set by the body: sitting down, seated, or getting up. */
  seated: boolean;
  /** Set by the body: busy sitting down or getting up; hold still. */
  busy: boolean;
  /** A sack on the shoulder. */
  load: boolean;
  /** A basket of bread on the head. */
  basket: boolean;
};

export function newPose(): Pose {
  return {
    speed: 0,
    airborne: false,
    sit: false,
    seated: false,
    busy: false,
    load: false,
    basket: false,
  };
}

type Clip =
  | "Idle_Loop"
  | "Walk_Loop"
  | "Jog_Fwd_Loop"
  | "Jump_Loop"
  | "Sitting_Enter"
  | "Sitting_Idle_Loop"
  | "Sitting_Exit";
const LOOPS: Clip[] = [
  "Idle_Loop",
  "Walk_Loop",
  "Jog_Fwd_Loop",
  "Jump_Loop",
  "Sitting_Idle_Loop",
];

/** A sack of wheat, carried on the right shoulder. */
const SACK = {
  geometry: new BoxGeometry(0.24, 0.2, 0.46),
  material: new MeshStandardMaterial({ color: "#cdb88d", roughness: 1 }),
};

/** A flat basket of loaves, carried on the head. */
function makeBasket() {
  const g = new Group();
  const wicker = new MeshStandardMaterial({ color: "#a37a45", roughness: 1 });
  const bread = new MeshStandardMaterial({ color: "#b07a3e", roughness: 0.8 });
  const tray = new Mesh(new CylinderGeometry(0.27, 0.22, 0.09, 14), wicker);
  tray.castShadow = true;
  g.add(tray);
  const loaf = new SphereGeometry(0.09, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const l = new Mesh(loaf, bread);
    l.position.set(Math.sin(a) * 0.14, 0.045, Math.cos(a) * 0.14);
    g.add(l);
  }
  const top = new Mesh(loaf, bread);
  top.position.y = 0.06;
  g.add(top);
  return g;
}

/** Put `thing` at `offset` from `bone`'s rest place, in the body's own frame, and let it ride the bone. */
function carry(
  model: Object3D,
  bone: string,
  thing: Object3D,
  offset: Vector3,
) {
  const b = model.getObjectByName(bone);
  if (!b) return;
  model.updateMatrixWorld(true);
  const at = model.worldToLocal(b.getWorldPosition(new Vector3()));
  model.add(thing);
  thing.position.copy(at).add(offset);
  thing.updateMatrixWorld(true);
  b.attach(thing);
}

/**
 * The body, dressed and animated from `pose`: the walker in undyed wool, or
 * in a life, the character's own.
 */
export default function Citizen({
  pose,
  character,
}: {
  pose: Pose;
  character?: Character | null;
}) {
  const man = useGLTF(CITIZEN_URL);
  const woman = useGLTF(CITIZEN_FEMALE_URL);
  const { scene, animations } = man;

  const { model, mixer, actions, sack, basket } = useMemo(() => {
    const male = kitFor(scene, "male", animations);
    const female = kitFor(woman.scene, "female", animations);
    const kit = character?.sex === "female" ? female : male;
    const look: Look = character
      ? {
          cloth: WOOL,
          skin: character.skin,
          hair: character.hair,
          hairColor: character.hairColor,
          beard: false,
        }
      : LOOK;
    const model = dress(kit, look);
    // On the right shoulder, along the shoulders' line.
    const sack = new Mesh(SACK.geometry, SACK.material);
    sack.castShadow = true;
    sack.visible = false;
    // Placed in the body's own frame (metres, facing +z, right hand at -x),
    // then handed to a bone keeping that placement, so it rides the walk
    // whatever the skeleton's units.
    carry(model, "spine_03", sack, new Vector3(-0.17, 0.24, -0.02));
    const basket = makeBasket();
    basket.visible = false;
    carry(model, "Head", basket, new Vector3(0, 0.22, 0.02));
    // Skinned bounds lag the pose; the walker is always in view, so never cull.
    cullable(model, false);
    const mixer = new AnimationMixer(model);
    const actions = new Map<Clip, AnimationAction>();
    for (const clip of kit.clips) {
      const a = mixer.clipAction(clip);
      if (!LOOPS.includes(clip.name as Clip)) {
        a.setLoop(LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      actions.set(clip.name as Clip, a);
    }
    return { model, mixer, actions, sack, basket };
  }, [scene, animations, woman.scene, character]);

  // Start the clips here, paired with stopping them on cleanup (which
  // development's strict mode runs between two mounts).
  useEffect(() => {
    for (const a of actions.values()) {
      a.enabled = true;
      a.setEffectiveWeight(0);
      a.play();
    }
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer, actions]);

  /** Sitting: standing → entering → seated → leaving → standing. */
  const state = useMemo(
    () => ({
      sit: "standing" as "standing" | "entering" | "seated" | "leaving",
      weights: new Map<Clip, number>(),
    }),
    [],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const play = (name: Clip) => {
      const a = actions.get(name);
      if (!a) return;
      a.reset();
      a.play();
    };
    const done = (name: Clip) => {
      const a = actions.get(name);
      return !a || a.time >= a.getClip().duration - 0.05;
    };

    // Sitting down and getting up are played through; everything else blends.
    if (pose.sit && state.sit === "standing") {
      state.sit = "entering";
      play("Sitting_Enter");
    } else if (state.sit === "entering" && done("Sitting_Enter")) {
      state.sit = "seated";
    } else if (
      !pose.sit &&
      (state.sit === "seated" || state.sit === "entering")
    ) {
      state.sit = "leaving";
      play("Sitting_Exit");
    } else if (state.sit === "leaving" && done("Sitting_Exit")) {
      state.sit = "standing";
    }
    pose.seated = state.sit !== "standing";
    pose.busy = state.sit === "entering" || state.sit === "leaving";

    const want = new Map<Clip, number>();
    if (state.sit === "entering") want.set("Sitting_Enter", 1);
    else if (state.sit === "seated") want.set("Sitting_Idle_Loop", 1);
    else if (state.sit === "leaving") want.set("Sitting_Exit", 1);
    else if (pose.airborne) want.set("Jump_Loop", 1);
    else if (pose.speed < 0.15) want.set("Idle_Loop", 1);
    else {
      // Walk, blending into a jog as the pace quickens.
      const j = Math.min(1, Math.max(0, (pose.speed - 2) / 1.5));
      want.set("Walk_Loop", 1 - j);
      want.set("Jog_Fwd_Loop", j);
    }
    const walk = actions.get("Walk_Loop");
    const jog = actions.get("Jog_Fwd_Loop");
    if (walk)
      walk.timeScale = Math.min(1.9, Math.max(0.6, pose.speed / WALK_CLIP));
    if (jog)
      jog.timeScale = Math.min(1.3, Math.max(0.7, pose.speed / JOG_CLIP));

    // Ease every clip's weight towards what's wanted.
    const k = 1 - Math.exp(-dt * 10);
    for (const [name, a] of actions) {
      const w = state.weights.get(name) ?? 0;
      const next = w + ((want.get(name) ?? 0) - w) * k;
      state.weights.set(name, next);
      a.setEffectiveWeight(next);
    }
    sack.visible = pose.load;
    basket.visible = pose.basket;
    mixer.update(dt);
  });

  return <primitive object={model} />;
}
