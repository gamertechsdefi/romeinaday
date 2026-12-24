"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  type AnimationAction,
  AnimationMixer,
  BoxGeometry,
  Color,
  Group,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from "three";
import { venueIn } from "../arena/venues";
import { brawl, FOES, type Foe, LIES_S, provoke } from "../crime/brawl";
import { GUARDS } from "../crime/chase";
import { CRIME, jailed, laidLow } from "../crime/state";
import { type Agent, allAgents } from "../people/agents";
import { roleOf } from "../people/identity";
import { agentOut, PEOPLE_STATE } from "../people/motion";
import { RIDERS } from "../ride/riders-out";
import { groundAt } from "../world/heightfield";
import {
  CITIZEN_FEMALE_URL,
  CITIZEN_URL,
  dress,
  HAIR_COLORS,
  HAIRS,
  headHeight,
  type Kit,
  kitFor,
  type Look,
  restyle,
  type Sex,
  WALK_CLIP,
} from "./body";
import { fists } from "./fists";
import type { Walk } from "./physics";
import { PLAYER } from "./player";

/**
 * The crowd near the walker, as full figures. The city's people are drawn
 * as small instanced figures for the view from the sky (people/People.tsx);
 * at street level those within REACH of the walker are left out of that
 * draw, and the same agents, at the same places along the same walks, are
 * drawn here instead: dressed, walking and standing about.
 *
 * Figures are a fixed number of bodies, re-dressed as people come and go. If
 * more people are near than there are bodies, the radius shrinks to fit the
 * nearest, so no one goes missing.
 */
const SLOTS: Record<Sex, number> = { male: 16, female: 8 };
const REACH = 42;
/** Grid cell for finding who is near, metres. */
const CELL = 32;
/** How fast a figure turns to face where it walks, per second. */
const TURN = 7;
/** Only those this near cast shadows, and are animated every frame. */
const CLOSE = 18;

/** The clips a figure blends between, in the order of its weights. */
const CLIPS = [
  "Walk_Loop",
  "Idle_Loop",
  "Idle_Talking_Loop",
  "Sword_Idle",
  "Sword_Attack",
] as const;
const [WALK, IDLE, TALK, GUARD, STRIKE] = [0, 1, 2, 3, 4];

/** The wooden practice sword (rudis), held in the right hand. */
const RUDIS = (() => {
  const g = new BoxGeometry(0.035, 0.05, 0.56).translate(0, 0, 0.22);
  return {
    geometry: g,
    material: new MeshStandardMaterial({ color: "#7a5636", roughness: 0.9 }),
  };
})();

/** The one nearest the player, by their number in the crowd; -1 for no one. */
export const STREET = { i: -1, d: Number.POSITIVE_INFINITY, time: 0 };
/** Where someone in the crowd is now, on the ground plane. */
export function personAt(i: number) {
  const f = FOES.get(i);
  if (f) return f.mode === "dead" ? null : { x: f.x, z: f.z };
  const a = allAgents()[i];
  if (!a || !agentOut(a)) return null;
  const p = place(a, STREET.time);
  return { x: p.x, z: p.z };
}

/** Whom a player may rob or strike: grown people, not in the arena. */
const fairGame = (a: Agent) =>
  a.role !== "gladiator" && roleOf(a.role).status !== "child";

/** Struck, or robbed and aware of it: they are in it now. */
export function turnOn(i: number) {
  const a = allAgents()[i];
  if (!a || !fairGame(a)) return null;
  return provoke(i, a, place(a, STREET.time), PEOPLE_STATE.hour);
}

/** Where they are: on their walk, or wherever a fight has taken them. */
function whereNow(i: number, a: Agent, time: number) {
  const f = FOES.get(i);
  if (!f) return place(a, time);
  at.x = f.x;
  at.z = f.z;
  at.dx = f.dx;
  at.dz = f.dz;
  at.moving = f.speed > 0.3;
  return at;
}

type Slot = {
  /** The body and its bones, for posing by hand. */
  body: Parameters<typeof fists>[0];
  /** Fists up, 0..1; and seconds into a punch. */
  guard: number;
  punch: number;
  blows: number;
  fall: number;
  sex: Sex;
  model: Object3D;
  mixer: AnimationMixer;
  /** One action per clip in CLIPS. */
  acts: AnimationAction[];
  /** The practice sword, shown only for gladiators. */
  sword: Object3D;
  /** Seconds until a gladiator's next stroke, and left of the current one. */
  cool: number;
  swing: number;
  /** The agent shown, or -1. */
  agent: number;
  yaw: number;
  y: number;
  /** Each clip's weight, eased towards the wanted one. */
  w: number[];
  /** Meshes that can cast a shadow. */
  casters: Object3D[];
  /** Animation time not yet played (far figures are updated every other frame). */
  owed: number;
};

/** Who is out, in which cells, by the segment they walk. */
function gridOf(agents: readonly Agent[]) {
  const cells = new Map<number, number[]>();
  agents.forEach((a, i) => {
    if (a.kind !== "person") return;
    const i0 = Math.floor(Math.min(a.ax, a.bx) / CELL);
    const i1 = Math.floor(Math.max(a.ax, a.bx) / CELL);
    const j0 = Math.floor(Math.min(a.az, a.bz) / CELL);
    const j1 = Math.floor(Math.max(a.az, a.bz) / CELL);
    // Long walks (the roads out of town) are few; keep their cells bounded.
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) return;
    for (let ci = i0; ci <= i1; ci++) {
      for (let cj = j0; cj <= j1; cj++) {
        const key = ci * 100_000 + cj;
        const list = cells.get(key);
        if (list) list.push(i);
        else cells.set(key, [i]);
      }
    }
  });
  return cells;
}

/**
 * Where an agent is and which way they face, on the ground plane: the same
 * sums as the people's vertex shader (and motion.ts).
 */
const at = { x: 0, z: 0, dx: 0, dz: 1, moving: false };
function place(a: Agent, time: number) {
  const dx = a.bx - a.ax;
  const dz = a.bz - a.az;
  const len = Math.hypot(dx, dz);
  at.x = a.ax;
  at.z = a.az;
  at.moving = false;
  if (len > 0.01 && a.speed > 0) {
    const t = ((((time * a.speed) / (2 * len) + a.phase) % 1) + 1) % 1;
    const s = t < 0.5 ? t * 2 : 2 - t * 2;
    at.x += dx * s;
    at.z += dz * s;
    const sign = t < 0.5 ? 1 : -1;
    at.dx = (sign * dx) / len;
    at.dz = (sign * dz) / len;
    at.moving = true;
  } else if (len > 0.0001) {
    at.dx = dx / len;
    at.dz = dz / len;
  } else {
    const an = a.phase * Math.PI * 2;
    at.dx = Math.cos(an);
    at.dz = Math.sin(an);
  }
  return at;
}

/** Which clips an agent should be showing, as weights in CLIPS order. */
const WANT = CLIPS.map(() => 0);
function wanted(a: Agent, moving: boolean, striking: boolean, foe?: Foe) {
  WANT.fill(0);
  if (striking) WANT[STRIKE] = 1;
  else if (moving) WANT[WALK] = 1;
  else if (a.role === "gladiator") WANT[GUARD] = 1;
  else if (foe?.mode === "fight") WANT[IDLE] = 1;
  else if (pick(a.seed, 5) < 0.45) WANT[TALK] = 1;
  else WANT[IDLE] = 1;
  return WANT;
}

/** A small, steady hash of an agent's seed, 0..1, for picking looks. */
function pick(seed: number, salt: number) {
  const x = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function lookOf(a: Agent, sex: Sex): Look {
  const hairs = HAIRS[sex];
  const grey = pick(a.seed, 3) < 0.1;
  return {
    cloth: new Color().setRGB(a.tint[0], a.tint[1], a.tint[2]),
    skin: a.skin,
    hair: hairs[Math.floor(pick(a.seed, 1) * hairs.length)],
    hairColor: grey
      ? HAIR_COLORS[HAIR_COLORS.length - 1]
      : HAIR_COLORS[Math.floor(pick(a.seed, 2) * (HAIR_COLORS.length - 1))],
    beard: sex === "male" && pick(a.seed, 4) < 0.18,
    bare: a.role === "gladiator",
  };
}

function makeSlot(kit: Kit, a: Agent | undefined): Slot {
  const look = a
    ? lookOf(a, kit.sex)
    : {
        cloth: new Color(1, 1, 1),
        skin: 1,
        hair: HAIRS[kit.sex][0],
        hairColor: HAIR_COLORS[0],
        beard: false,
      };
  const body = dress(kit, look);
  const model = new Group();
  model.rotation.order = "YXZ";
  model.add(body);
  model.visible = false;
  const casters: Object3D[] = [];
  const bone: Record<string, Object3D> = {};
  body.traverse((o) => {
    bone[o.name] ??= o;
    if (o.castShadow) casters.push(o);
  });
  const mixer = new AnimationMixer(body);
  const acts = CLIPS.map((name) => {
    const c = kit.clips.find((k) => k.name === name);
    if (!c) throw new Error(`citizen has no ${name}`);
    return mixer.clipAction(c);
  });
  acts[STRIKE].setLoop(LoopOnce, 1);
  acts[STRIKE].clampWhenFinished = true;
  const sword = new Mesh(RUDIS.geometry, RUDIS.material);
  sword.castShadow = true;
  sword.visible = false;
  body.getObjectByName("hand_r")?.add(sword);
  return {
    body: { model: body, bone },
    guard: 0,
    punch: PUNCH,
    blows: 0,
    fall: 0,
    sex: kit.sex,
    model,
    mixer,
    acts,
    sword,
    cool: 0,
    swing: 0,
    agent: -1,
    yaw: 0,
    y: 0,
    w: CLIPS.map(() => 0),
    casters,
    owed: 0,
  };
}

/** Seconds a passer-by takes over a punch. */
const PUNCH = 0.6;

type Near = { i: number; d: number };

export default function Townspeople({ walk }: { walk: Walk }) {
  const man = useGLTF(CITIZEN_URL);
  const woman = useGLTF(CITIZEN_FEMALE_URL);

  const crowd = useMemo(() => {
    // The man's kit first: the woman's clips are scaled from his.
    const kits = {
      male: kitFor(man.scene, "male", man.animations),
      female: kitFor(woman.scene, "female", man.animations),
    };
    const size = {
      male: 1,
      female: headHeight(kits.male) / headHeight(kits.female),
    };
    const slots: Slot[] = [];
    for (const sex of ["male", "female"] as const) {
      for (let k = 0; k < SLOTS[sex]; k++)
        slots.push(makeSlot(kits[sex], undefined));
    }
    const root = new Group();
    root.name = "townspeople";
    for (const s of slots) root.add(s.model);
    return { kits, size, slots, root };
  }, [man, woman]);

  // Clips start here and stop on cleanup, which development's strict mode
  // runs between two mounts; and the crowd's own figures come back.
  useEffect(() => {
    for (const s of crowd.slots) {
      for (const a of s.acts) {
        a.enabled = true;
        a.setEffectiveWeight(0);
        a.play();
      }
    }
    // For tests and debugging in development.
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { __townspeople: unknown }).__townspeople = crowd;
    }
    return () => {
      for (const s of crowd.slots) {
        s.mixer.stopAllAction();
        s.agent = -1;
        s.model.visible = false;
      }
      PEOPLE_STATE.near.z = 0;
    };
  }, [crowd]);

  const state = useMemo(
    () => ({
      agents: null as readonly Agent[] | null,
      grid: new Map<number, number[]>(),
      stamp: new Int32Array(0),
      frame: 0,
      near: [] as Near[],
      chosen: new Set<number>(),
    }),
    [],
  );

  useFrame((three, delta) => {
    const dt = Math.min(delta, 0.1);
    const time = three.clock.elapsedTime;
    const agents = allAgents();
    if (agents.length === 0 || !PLAYER.placed) return;
    if (agents !== state.agents) {
      state.agents = agents;
      state.grid = gridOf(agents);
      state.stamp = new Int32Array(agents.length);
    }

    // Everyone out within reach, nearest first.
    const px = PLAYER.x;
    const pz = PLAYER.z;
    const near = state.near;
    near.length = 0;
    const frame = ++state.frame;
    const i0 = Math.floor((px - REACH) / CELL);
    const i1 = Math.floor((px + REACH) / CELL);
    const j0 = Math.floor((pz - REACH) / CELL);
    const j1 = Math.floor((pz + REACH) / CELL);
    for (let ci = i0; ci <= i1; ci++) {
      for (let cj = j0; cj <= j1; cj++) {
        const list = state.grid.get(ci * 100_000 + cj);
        if (!list) continue;
        for (const i of list) {
          if (state.stamp[i] === frame) continue;
          state.stamp[i] = frame;
          const a = agents[i];
          // In a fight, or dead of one: counted below.
          if (!agentOut(a) || FOES.has(i)) continue;
          const p = place(a, time);
          const d = Math.hypot(p.x - px, p.z - pz);
          if (d < REACH) near.push({ i, d });
        }
      }
    }
    brawl(
      walk,
      dt,
      (i) => (agents[i] && agentOut(agents[i]) ? place(agents[i], time) : null),
      CRIME.hiding ||
        CRIME.beaten > 0 ||
        laidLow() ||
        jailed() ||
        !!venueIn(px, pz),
    );
    for (const [i, f] of FOES) {
      if (!agents[i] || (f.mode === "dead" && f.t > LIES_S)) continue;
      near.push({ i, d: Math.hypot(f.x - px, f.z - pz) });
    }
    near.sort((p, q) => p.d - q.d);
    // Children are left alone, and gladiators carry no purse.
    const by = near.find(
      (n) => fairGame(agents[n.i]) && FOES.get(n.i)?.mode !== "dead",
    );
    STREET.i = by?.i ?? -1;
    STREET.d = by?.d ?? Number.POSITIVE_INFINITY;
    STREET.time = time;

    // As many as there are bodies for; the radius stops short of the first
    // left over, so the instanced crowd still draws them.
    // Each watchman and rider out takes the place of one: no more to draw in a chase.
    let watch = RIDERS.out;
    for (const g of GUARDS) if (g.on) watch++;
    const room = {
      male: Math.max(3, SLOTS.male - watch),
      female: SLOTS.female,
    };
    let radius = REACH;
    const chosen = state.chosen;
    chosen.clear();
    for (const n of near) {
      const sex: Sex = agents[n.i].female ? "female" : "male";
      if (room[sex] === 0) {
        radius = n.d;
        break;
      }
      room[sex]--;
      chosen.add(n.i);
    }
    PEOPLE_STATE.near.set(px, pz, radius);

    // Keep the bodies already showing someone still chosen; free the rest.
    for (const s of crowd.slots) {
      if (s.agent >= 0 && chosen.has(s.agent)) chosen.delete(s.agent);
      else s.agent = -1;
    }
    // Dress a free body for each newcomer.
    for (const i of chosen) {
      const a = agents[i];
      const sex: Sex = a.female ? "female" : "male";
      const s = crowd.slots.find((q) => q.sex === sex && q.agent < 0);
      if (!s) continue;
      s.agent = i;
      restyle(s.model.children[0], lookOf(a, sex));
      const p = whereNow(i, a, time);
      s.fall = 0;
      s.guard = 0;
      s.punch = PUNCH;
      s.blows = FOES.get(i)?.blows ?? 0;
      s.yaw = Math.atan2(p.dx, p.dz);
      s.y = Number.NaN;
      s.w = wanted(a, p.moving, false).slice();
      s.sword.visible = a.role === "gladiator";
      s.swing = 0;
      s.cool = pick(a.seed, 7) * 3;
      // Not all in step.
      for (const act of s.acts)
        act.time = pick(a.seed, 6) * act.getClip().duration;
      s.model.scale.setScalar(a.size * crowd.size[sex]);
    }

    for (const s of crowd.slots) {
      s.model.visible = s.agent >= 0;
      if (s.agent < 0) continue;
      const a = agents[s.agent];
      const foe = FOES.get(s.agent);
      const p = whereNow(s.agent, a, time);

      // Stand on whatever is there: paving, steps, a bridge.
      const guess = Math.max(groundAt(p.x, p.z), a.yMin) + a.lift;
      const floor = walk.floor(p.x, guess, p.z);
      const y = floor ?? guess;
      s.y =
        Number.isNaN(s.y) || Math.abs(y - s.y) > 1
          ? y
          : s.y + (y - s.y) * Math.min(1, dt * 12);
      s.model.position.set(p.x, s.y, p.z);

      // Turn to face the way they go, quickly at the end of a walk.
      const want = Math.atan2(p.dx, p.dz);
      let turn = want - s.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      s.yaw += turn * Math.min(1, dt * TURN);
      s.model.rotation.y = s.yaw;
      // Killed: down on their back.
      s.fall = foe?.mode === "dead" ? Math.min(1, s.fall + dt * 2.2) : 0;
      s.model.rotation.x = (-(s.fall ** 2) * Math.PI) / 2;
      s.model.position.y += 0.13 * s.fall;
      if (foe && foe.blows !== s.blows) {
        s.blows = foe.blows;
        s.punch = 0;
      } else s.punch += dt;
      s.guard +=
        (Number(foe?.mode === "fight") - s.guard) * Math.min(1, dt * 8);

      // Gladiators drill: on guard, then a stroke now and then.
      if (a.role === "gladiator" && !p.moving) {
        s.swing -= dt;
        s.cool -= dt;
        if (s.swing <= 0 && s.cool <= 0) {
          const strike = s.acts[STRIKE];
          strike.reset();
          strike.play();
          s.swing = strike.getClip().duration;
          s.cool = s.swing + 1.2 + pick(a.seed + time, 8) * 2.5;
        }
      }
      const target = wanted(a, p.moving, s.swing > 0 && !s.fall, foe);
      // Into a stroke fast; everything else eases.
      const k = Math.min(1, dt * (s.swing > 0 ? 14 : 6));
      for (let q = 0; q < s.acts.length; q++) {
        s.w[q] += (target[q] - s.w[q]) * k;
        s.acts[q].setEffectiveWeight(s.w[q]);
      }
      // The walk's stride matched to their pace (scaled with their height).
      s.acts[WALK].timeScale = Math.min(
        1.9,
        Math.max(0.5, (foe?.speed ?? a.speed) / (WALK_CLIP * s.model.scale.x)),
      );
      const close = Math.hypot(p.x - px, p.z - pz) < CLOSE;
      if (s.casters[0] && s.casters[0].castShadow !== close) {
        for (const c of s.casters) c.castShadow = close;
      }
      s.owed += dt;
      if (close || (frame + s.agent) % 2 === 0) {
        s.mixer.update(s.owed);
        s.owed = 0;
        fists(s.body, s.guard, s.punch / PUNCH, s.blows % 2 === 1);
      }
    }
  });

  return <primitive object={crowd.root} />;
}
