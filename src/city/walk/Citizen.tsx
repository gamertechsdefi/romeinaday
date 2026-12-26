"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useId, useMemo } from "react";
import {
  type AnimationAction,
  AnimationMixer,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import type { WeaponId } from "../crime/kit";
import type { MoveId } from "../crime/moves";
import type { Character } from "../life/model";
import { ripple } from "../swim/ripples";
import { aim } from "./aim";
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
import { makeBroom } from "./broom";
import { carry } from "./carry";
import { type Body, stands } from "./contact";
import { cuts, type Fighting, fight, PLAYS } from "./fists";
import { PLAYER } from "./player";
import {
  makeRod,
  makeShield,
  oar,
  prays,
  reins,
  rod,
  shield,
  sweeps,
} from "./poses";
import { swim } from "./swimming";
import { weapon as makeWeapon } from "./weapons";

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
  /** Astride a horse, 0 to 1; and how high above their feet's place. */
  ride: number;
  lift: number;
  /** Tipped forward with the horse, radians. */
  tilt: number;
  /** The reins given a shake: the pace of the gallop, 0 to 1. */
  gallop: number;
  /** Out of their depth, swimming or treading water. */
  swim?: boolean;
  /** Not to be seen now: hold still, at no cost. */
  away?: boolean;
  /** Changes with each blow they strike. */
  strike?: number;
  /** What they strike with; nothing for a bare fist. */
  weapon?: WeaponId | null;
  /** Which blow it is, and which in a run of quick ones. */
  move?: MoveId;
  run?: number;
  /** Arms up on guard; an arm going back for a heavy blow, 0..1. */
  block?: boolean;
  wind?: number;
  /** Springing aside: how far through it, 0..1, and which way (x to their
   * left, z forward). */
  dodge?: { t: number; x: number; z: number } | null;
  /** Dead in the street. */
  fallen?: boolean;
  /** Driving a chariot: how far they lean into it, 0..1, and to the side. */
  drive?: { lean: number; side: number } | null;
  /** At a skiff's oar: its round, and how hard, 0..1. */
  oar?: { round: number; go: number } | null;
  /** On guard with a shield: how high it is, 0..1. */
  shield?: number | null;
  /** Fishing: how far the rod dips, 0..1. */
  rod?: number | null;
  /** At prayer: whose way, and for how many seconds. */
  pray?: { faith: "church" | "mosque"; t: number } | null;
  /** Sweeping, for so many seconds. */
  sweep?: number | null;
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
    ride: 0,
    lift: 0,
    tilt: 0,
    gallop: 0,
  };
}

type Clip =
  | "Idle_Loop"
  | "Walk_Loop"
  | "Jog_Fwd_Loop"
  | "Jump_Loop"
  | "Sitting_Enter"
  | "Sitting_Idle_Loop"
  | "Sitting_Exit"
  | "Sword_Attack";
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

/** The city watch: a madder tunic, a leather cap and a cudgel. */
const WATCH_CLOTH = new Color("#7a2a1f");
const LEATHER = new MeshStandardMaterial({ color: "#4a3323", roughness: 0.75 });
const CAP = new SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, 1.75).scale(
  0.95,
  1.1,
  1.1,
);
/** How long a weapon stays out, or fists up, after a blow, seconds. */
const DRAWN = 3;
/** A blow from the saddle, seconds. */
const SADDLE_BLOW_S = 0.55;

const at = new Vector3();
const ahead = new Vector3();

/** Whether it is drawn at all. */
function shown(o: Object3D) {
  for (let p: Object3D | null = o; p; p = p.parent)
    if (!p.visible) return false;
  return true;
}

/** Knees out round the horse, hands to the reins, leaning into a gallop. */
function astride(
  b: Parameters<typeof aim>[0],
  { ride, gallop }: Pose,
  /** The right arm out for a blow, 0..1. */
  blow: number,
) {
  b.model.updateMatrixWorld(true);
  aim(b, "spine_01", "spine_03", [0, 1, 0.05 + 0.4 * gallop], ride);
  for (const [s, x] of [
    ["l", 1],
    ["r", -1],
  ] as const) {
    aim(b, `thigh_${s}`, `calf_${s}`, [x * 0.62, -0.62, 0.62], ride);
    aim(b, `calf_${s}`, `foot_${s}`, [x * 0.02, -1, -0.32], ride);
    aim(b, `foot_${s}`, `ball_${s}`, [x * 0.2, -0.35, 1], ride);
    const k = s === "r" ? blow : 0;
    const mix = (a: number, c: number) => a + (c - a) * k;
    aim(
      b,
      `upperarm_${s}`,
      `lowerarm_${s}`,
      [x * mix(0.2, 0.9), mix(-1, -0.25), mix(0.3, 0.45)],
      ride,
    );
    aim(
      b,
      `lowerarm_${s}`,
      `hand_${s}`,
      [x * mix(-0.3, 0.7), mix(0.05, -0.7), mix(1, 0.4)],
      ride,
    );
  }
}

/**
 * The body, dressed and animated from `pose`: the walker in undyed wool, or
 * in a life, the character's own.
 */
export default function Citizen({
  pose,
  character,
  watch = false,
  cloth = WOOL,
  own = false,
  touch,
}: {
  pose: Pose;
  character?: Character | null;
  /** One of the city watch. */
  watch?: boolean;
  cloth?: Color;
  /** The player's own: everyone else's is in their way (contact.ts). */
  own?: boolean;
  /** How others meet them, if not as anyone. */
  touch?: Partial<Body>;
}) {
  const id = useId();
  const man = useGLTF(CITIZEN_URL);
  const woman = useGLTF(CITIZEN_FEMALE_URL);
  const { scene, animations } = man;

  const { model, mixer, actions, sack, basket, body, hand, held } =
    useMemo(() => {
      const male = kitFor(scene, "male", animations);
      const female = kitFor(woman.scene, "female", animations);
      const kit = character?.sex === "female" ? female : male;
      const look: Look = character
        ? {
            cloth: watch ? WATCH_CLOTH : cloth,
            shoes: watch ? "boots" : "sandals",
            skin: character.skin,
            face: character.face,
            stubble: watch ? 0.4 : 0,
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
      if (watch) {
        const cap = new Mesh(CAP, LEATHER);
        carry(model, "Head", cap, new Vector3(0, 0.13, 0.015));
      }
      // The watch always has one in hand; anyone else, only for a blow.
      const hand = new Group();
      if (watch) hand.add(makeWeapon("cudgel"));
      model.getObjectByName("hand_r")?.add(hand);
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
      const bone: Record<string, Object3D> = {};
      model.traverse((o) => {
        bone[o.name] ??= o;
      });
      const body = { model, bone };
      // Made when first needed.
      const held = {
        shield: null as Object3D | null,
        rod: null as Object3D | null,
        broom: null as Object3D | null,
      };
      return { model, mixer, actions, sack, basket, body, hand, held };
    }, [scene, animations, woman.scene, character, watch, cloth]);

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
      strike: 0,
      /** Seconds left of a blow, and how far fallen, 0..1. */
      blow: 0,
      fall: 0,
      /** Seconds since the last blow, and what it was; how far the fists are
       * up; and what is in the hand. */
      since: 9,
      how: {
        guard: 0,
        block: 0,
        wind: 0,
        move: "quick",
        t: 9,
        run: 0,
        armed: false,
        still: 0,
      } as Fighting,
      held: null as WeaponId | null,
      /** In the water, and stretched out in it, 0..1; the arms' round; and
       * until the next ring in the water, seconds. */
      wet: 0,
      lie: 0,
      stroke: 0,
      ring: 0,
    }),
    [],
  );

  useFrame((_, delta) => {
    if (pose.away) return;
    if (
      !own &&
      !pose.fallen &&
      !pose.swim &&
      !pose.drive &&
      !pose.oar &&
      pose.ride < 0.5 &&
      shown(model)
    ) {
      model.parent?.getWorldPosition(at);
      if (Math.hypot(at.x - PLAYER.x, at.z - PLAYER.z) < 8)
        stands(id, at.x, at.y, at.z, touch);
    }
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

    if ((pose.strike ?? 0) !== state.strike) {
      state.strike = pose.strike ?? 0;
      if (Date.now() - state.strike < 1000) {
        const { how } = state;
        state.since = 0;
        how.move = pose.move ?? "quick";
        how.run = pose.run ?? 0;
        how.armed = watch || !!pose.weapon;
        if (cuts(how)) {
          play("Sword_Attack");
          state.blow = 0.75;
        } else state.blow = 0;
      }
    }
    state.since += dt;
    state.blow = Math.max(0, state.blow - dt);
    if (!watch) {
      const now = pose.weapon ?? null;
      if (now !== state.held) {
        state.held = now;
        hand.clear();
        if (now) hand.add(makeWeapon(now));
      }
      hand.visible =
        (state.since < DRAWN || pose.shield != null) &&
        !pose.swim &&
        !pose.drive &&
        !pose.oar;
    }
    state.fall = Math.min(
      1,
      Math.max(0, state.fall + dt * (pose.fallen ? 2.2 : -2.6)),
    );

    const want = new Map<Clip, number>();
    if (pose.fallen) want.set("Idle_Loop", 1);
    else if (state.blow > 0.1 && pose.ride < 0.5) want.set("Sword_Attack", 1);
    else if (state.sit === "entering") want.set("Sitting_Enter", 1);
    else if (state.sit === "seated") want.set("Sitting_Idle_Loop", 1);
    else if (state.sit === "leaving") want.set("Sitting_Exit", 1);
    else if (pose.ride > 0.5) want.set("Idle_Loop", 1);
    else if (pose.swim) want.set("Idle_Loop", 1);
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
    const k = 1 - Math.exp(-dt * (state.blow > 0 ? 22 : 10));
    for (const [name, a] of actions) {
      const w = state.weights.get(name) ?? 0;
      const next = w + ((want.get(name) ?? 0) - w) * k;
      state.weights.set(name, next);
      a.setEffectiveWeight(next);
    }
    sack.visible = pose.load;
    basket.visible = pose.basket;
    mixer.update(dt);
    const tilt = pose.tilt * pose.ride;
    // Onto their back, faster as they go.
    const fall = state.fall ** 2;
    model.rotation.x = tilt - (fall * Math.PI) / 2;
    model.position.y = pose.lift * Math.cos(tilt) + 0.13 * fall;
    model.position.z = pose.lift * Math.sin(tilt);
    if (pose.ride > 0)
      astride(
        body,
        pose,
        state.since < SADDLE_BLOW_S
          ? Math.sin((state.since / SADDLE_BLOW_S) * Math.PI)
          : 0,
      );
    model.rotation.y = 0;
    const ease = 1 - Math.exp(-dt * 5);
    state.wet += (Number(!!pose.swim) - state.wet) * ease * 1.4;
    const off = pose.swim ? Math.min(1, pose.speed / 0.8) : 0;
    state.lie += (off - state.lie) * ease * 0.7;
    if (state.wet > 0.01) {
      state.stroke += dt * (2.2 + 2.1 * pose.speed * state.lie);
      swim(body, state.wet, state.lie, state.stroke);
      state.ring -= dt;
      if (pose.swim && state.ring <= 0) {
        state.ring = 0.9 - 0.55 * state.lie;
        model.parent?.getWorldPosition(at);
        model.parent?.getWorldDirection(ahead);
        const reach = 0.75 * state.lie;
        ripple(
          at.x + ahead.x * reach,
          at.z + ahead.z * reach,
          0.5 + 0.22 * pose.speed,
        );
      }
    }
    if (pose.drive) reins(body, pose.drive.lean, pose.drive.side);
    if (pose.oar) oar(body, pose.oar.round, pose.oar.go);
    if (pose.rod != null && !held.rod) {
      held.rod = makeRod();
      model.add(held.rod);
    }
    if (held.rod) held.rod.visible = pose.rod != null;
    if (held.rod && pose.rod != null) {
      model.updateMatrixWorld(true);
      rod(body, held.rod, pose.rod);
    }
    if (pose.sweep != null && !held.broom) {
      held.broom = makeBroom();
      model.add(held.broom);
    }
    if (held.broom) held.broom.visible = pose.sweep != null;
    if (held.broom && pose.sweep != null) sweeps(body, held.broom, pose.sweep);
    if (pose.pray) prays(body, pose.pray.faith, pose.pray.t);
    // Fists up for a while after a punch, unless running or sat down.
    const able =
      !pose.fallen &&
      pose.ride < 0.1 &&
      !pose.swim &&
      !pose.drive &&
      !pose.oar &&
      !pose.pray &&
      pose.sweep == null &&
      state.sit === "standing";
    const { how } = state;
    how.t = able ? state.since / PLAYS[how.move] : 9;
    const up = how.t < 1 || (state.since < DRAWN && pose.speed < 2.5);
    const to = (was: number, now: number) =>
      was + (now - was) * (1 - Math.exp(-dt * 18));
    // With a sword and a shield they are held by poses.ts.
    const ring = pose.shield != null;
    how.guard = to(how.guard, Number(able && up && !watch && !ring));
    how.block = to(how.block, Number(able && !!pose.block));
    how.wind = to(how.wind, able ? (pose.wind ?? 0) : 0);
    how.still = to(how.still, Number(pose.speed < 0.5 && !pose.airborne));
    if (!watch) how.armed = !!state.held;
    fight(body, how);
    // After the blow: the shield stays on the arm through it.
    if (pose.shield != null && !held.shield) {
      held.shield = makeShield();
      model.add(held.shield);
    }
    if (held.shield) held.shield.visible = pose.shield != null;
    if (held.shield && pose.shield != null) {
      model.updateMatrixWorld(true);
      shield(body, held.shield, pose.shield);
    }
    if (pose.dodge && able) {
      // Low, and leaning the way they go.
      const { t, x, z } = pose.dodge;
      const low = Math.sin(Math.min(1, t) * Math.PI);
      model.rotation.x += 0.42 * low * z;
      model.rotation.z = -0.42 * low * x;
      model.position.y -= 0.12 * low;
    } else if (!pose.drive) model.rotation.z = 0;
  });

  return <primitive object={model} />;
}
