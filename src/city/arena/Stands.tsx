"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  type AnimationAction,
  AnimationMixer,
  Group,
  Mesh,
  type Object3D,
  Vector3,
} from "three";
import { PEOPLE_STATE } from "../people/motion";
import {
  CITIZEN_FEMALE_URL,
  CITIZEN_URL,
  cullable,
  dress,
  type Kit,
  kitFor,
  prepare,
  restyle,
} from "../walk/body";
import { type Bystanders, bystanders, numbersOf } from "../walk/bystanders";
import { carry } from "../walk/carry";
import { HATS } from "../walk/hats";
import { PLAYER } from "../walk/player";
import { eventAt } from "./events";
import type { Sitter } from "./seating";
import {
  castJobs,
  castOf,
  cheerPose,
  eased,
  hatOn,
  inStands,
  lookOf,
  luckOf,
  paceOf,
  partOf,
  rise,
  SITS,
  sitPose,
  TIERS,
  type Tier,
  uniforms,
  waysOf,
} from "./spectators";
import { FIGHT, showTime } from "./state";
import type { VenueId } from "./venues";

/**
 * The spectators, drawn here and nowhere else, on their feet when the stands
 * roar. They are not other players. The nearest few in view have full bodies;
 * beyond them the same people are light figures, in three sizes of grain,
 * each kind in one draw. Those between the camera and the player are left
 * out, or they would fill the view.
 */

/** How many full bodies there are, and how near, metres. */
const FULL = { male: 6, female: 3 };
const FULL_REACH = 9;
/** How far from the camera the finer figures go, and at most how many. */
const REACH = { near: 17, middle: 46 };
const MOST = { near: 320, middle: 2400 };
const SEXES = ["male", "female"] as const;
type Sex = (typeof SEXES)[number];

/** A full body, and who it is now. */
type Slot = {
  sex: Sex;
  model: Group;
  body: { model: Object3D; bone: Record<string, Object3D> };
  mixer: AnimationMixer;
  sit: AnimationAction;
  stand: AnimationAction;
  hat: Mesh;
  as: number;
};

function makeSlot(kit: Kit, sex: Sex): Slot {
  const figure = dress(kit, {
    cloth: kit.sex === "male" ? WHITE.male : WHITE.female,
    skin: 1,
    hair: "",
    hairColor: "#2b1d14",
    beard: false,
  });
  const model = new Group().add(figure);
  model.visible = false;
  cullable(model, false);
  const bone: Record<string, Object3D> = {};
  figure.traverse((o) => {
    bone[o.name] ??= o;
  });
  const mixer = new AnimationMixer(figure);
  const play = (name: string) => {
    const clip = kit.clips.find((c) => c.name === name);
    if (!clip) throw new Error(`citizen has no ${name}`);
    return mixer.clipAction(clip);
  };
  const straw = HATS[1];
  const hat = new Mesh(straw.geometry, straw.material);
  carry(figure, "Head", hat, new Vector3(0, straw.up, 0.012));
  return {
    sex,
    model,
    body: { model: figure, bone },
    mixer,
    sit: play("Sitting_Idle_Loop"),
    stand: play("Idle_Loop"),
    hat,
    as: -1,
  };
}
const WHITE = { male: HATS[0].material.color, female: HATS[1].material.color };

function build(all: Sitter[], kits: Record<Sex, Kit>) {
  const root = new Group();
  root.name = "stands";
  const slots = SEXES.flatMap((sex) =>
    Array.from({ length: FULL[sex] }, () => makeSlot(kits[sex], sex)),
  );
  for (const s of slots) root.add(s.model);
  return {
    root,
    slots,
    all,
    /** All of one height, before each is given their own. */
    tall: { male: 1, female: kits.male.stature / kits.female.stature },
    shared: uniforms(),
    /** Where the finer figures are chosen from, and how far they go. */
    reach: { value: [0, -1000, 0, 0] },
    light: null as Record<Sex, Record<Tier, Bystanders>> | null,
    /** Looks as numbers, by who it is; and where they are in the world. */
    looks: [] as Float32Array[],
    luck: [] as number[],
    at: new Float32Array(all.length * 3),
    roar: 0,
    /** How it was when last chosen. */
    shown: -1,
    eye: new Vector3(0, -1000, 0),
    ahead: new Vector3(),
    chosen: [] as { i: number; d: number }[],
    frame: 0,
  };
}
type Made = ReturnType<typeof build>;

/** Someone's place among light figures. */
function put(made: Made, to: Bystanders, i: number) {
  const s = made.all[i];
  const { sit, cheer } = waysOf(s);
  const size = s.size * made.tall[s.female ? "female" : "male"];
  to.add(
    s.x,
    s.y,
    s.z,
    s.yaw,
    made.luck[i],
    sit + cheer * SITS,
    size,
    size,
    made.looks[i],
  );
}
const sexOf = (s: Sitter): Sex => (s.female ? "female" : "male");

/** Everyone in their light figures, once those are carved. */
function fill(made: Made, kits: Record<Sex, Kit>) {
  const { all, shared, reach } = made;
  const women = all.filter((s) => s.female).length;
  made.looks = all.map((s) => numbersOf(lookOf(s), hatOn(s)));
  made.luck = all.map(luckOf);
  const of = (sex: Sex) => {
    const cast = castOf(kits[sex]);
    if (!cast) throw new Error("the stands are not ready");
    const far = sex === "female" ? women : all.length - women;
    return Object.fromEntries(
      TIERS.map((tier) => {
        const l = bystanders(
          kits[sex],
          tier === "far" ? far : MOST[tier],
          cast[tier],
          inStands(shared, tier === "far" ? reach : undefined),
        );
        l.mesh.receiveShadow = tier !== "far";
        made.root.add(l.mesh);
        return [tier, l];
      }),
    ) as Record<Tier, Bystanders>;
  };
  made.light = { male: of("male"), female: of("female") };
  made.shown = -1;
}

const v = new Vector3();
const ahead = new Vector3();

/** Who gets which figure, from where the camera is. */
function choose(made: Made, count: number, eye: Vector3) {
  const { light, all, at, chosen } = made;
  if (!light) return;
  if (made.shown !== count) {
    // How many there are has changed (or this is the first time): all again.
    made.shown = count;
    made.root.updateWorldMatrix(true, false);
    for (const sex of SEXES) light[sex].far.begin();
    for (let i = 0; i < count; i++) {
      const s = all[i];
      put(made, light[sexOf(s)].far, i);
      v.set(s.x, s.y + 0.8, s.z)
        .applyMatrix4(made.root.matrixWorld)
        .toArray(at, i * 3);
    }
    for (const sex of SEXES) light[sex].far.end();
  }
  made.eye.copy(eye);
  made.ahead.copy(ahead);
  chosen.length = 0;
  let near = 0;
  for (let i = 0; i < count; i++) {
    const x = at[i * 3] - eye.x;
    const y = at[i * 3 + 1] - eye.y;
    const z = at[i * 3 + 2] - eye.z;
    const d = Math.hypot(x, y, z);
    if (d >= REACH.middle) continue;
    chosen.push({ i, d });
    if (d < REACH.near) near++;
  }
  // Nobody goes missing where it is crowded: the finer figures stop short.
  let limit = REACH.middle;
  if (chosen.length > MOST.middle || near > MOST.near)
    chosen.sort((a, b) => a.d - b.d);
  if (chosen.length > MOST.middle) {
    limit = chosen[MOST.middle].d;
    chosen.length = MOST.middle;
  }
  const close = near > MOST.near ? chosen[MOST.near].d : REACH.near;
  made.reach.value = [eye.x, eye.y, eye.z, limit];

  // Full bodies for the nearest in view.
  const front = (i: number, d: number) =>
    (at[i * 3] - eye.x) * ahead.x +
      (at[i * 3 + 1] - eye.y) * ahead.y +
      (at[i * 3 + 2] - eye.z) * ahead.z >
    d * 0.45 - 0.6;
  const full = new Set<number>();
  const room = {
    male: Math.ceil(FULL.male * PEOPLE_STATE.density),
    female: Math.ceil(FULL.female * PEOPLE_STATE.density),
  };
  const first = chosen
    .filter(({ i, d }) => d < FULL_REACH && front(i, d) && !inWay(made, i))
    .sort((a, b) => a.d - b.d);
  for (const { i } of first) {
    const sex = sexOf(all[i]);
    if (room[sex]-- > 0) full.add(i);
  }
  for (const s of made.slots) {
    if (full.has(s.as)) full.delete(s.as);
    else s.as = -1;
  }
  for (const i of full) {
    const s = made.slots.find((q) => q.as < 0 && q.sex === sexOf(all[i]));
    if (s) seat(made, s, i);
  }
  const taken = new Set(made.slots.map((s) => s.as));
  for (const sex of SEXES) {
    light[sex].near.begin();
    light[sex].middle.begin();
  }
  for (const { i, d } of chosen) {
    if (taken.has(i) || !front(i, d)) continue;
    put(made, light[sexOf(all[i])][d < close ? "near" : "middle"], i);
  }
  for (const sex of SEXES) {
    light[sex].near.end();
    light[sex].middle.end();
  }
}

/** Between the camera and the player, as the shader has it. */
function inWay({ at, shared }: Made, i: number) {
  const [ax, ay, az] = shared.uFrom.value;
  const [bx, by, bz] = shared.uTo.value;
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const [x, y, z] = [at[i * 3] - ax, at[i * 3 + 1] - ay, at[i * 3 + 2] - az];
  const k = Math.min(
    1,
    Math.max(
      0,
      (x * dx + y * dy + z * dz) / Math.max(dx * dx + dy * dy + dz * dz, 0.01),
    ),
  );
  return Math.hypot(x - dx * k, y - dy * k, z - dz * k) < 1.3;
}

/** A full body becomes someone. */
function seat(made: Made, s: Slot, i: number) {
  const who = made.all[i];
  s.as = i;
  restyle(s.body.model, lookOf(who));
  s.hat.visible = hatOn(who) >= 0;
  s.model.position.set(who.x, who.y, who.z);
  s.model.rotation.y = who.yaw;
  s.model.scale.setScalar(who.size * made.tall[s.sex]);
  s.sit.time = made.luck[i] * s.sit.getClip().duration;
  s.stand.time = made.luck[i] * s.stand.getClip().duration;
}

/** The full bodies, as they sit or stand at this moment. */
function move(made: Made, time: number) {
  made.slots.forEach((s, n) => {
    s.model.visible = s.as >= 0 && !inWay(made, s.as);
    if (!s.model.visible) return;
    const luck = made.luck[s.as];
    const up = eased(made.shared.uUp.value[partOf(luck)]);
    // Sitting still, every third frame will do.
    if (up === 0 && (made.frame + n) % 3 && s.model.userData.as === s.as)
      return;
    s.model.userData.as = s.as;
    const { sit, cheer } = waysOf(made.all[s.as]);
    s.sit.setEffectiveWeight(1 - up);
    s.stand.setEffectiveWeight(up);
    s.mixer.update(0);
    const pace = paceOf(luck);
    if (up < 1) sitPose(s.body, sit, time * pace.sit + luck * 9, 1 - up);
    if (up > 0) cheerPose(s.body, cheer, time * pace.cheer + luck * 9, up);
  });
}

export default function Stands({
  venue,
  seats,
  roar,
}: {
  venue?: VenueId;
  /** How loud they are, 0 to 1, if not as the venue's show has it. */
  roar?: () => number;
  /** Who sits where, in the venue's own frame. */
  seats: () => Sitter[];
}) {
  const man = useGLTF(CITIZEN_URL);
  const woman = useGLTF(CITIZEN_FEMALE_URL);
  const { made, kits } = useMemo(() => {
    // The man's kit first: the woman's clips are scaled from his.
    const male = kitFor(man.scene, "male", man.animations);
    const kits = {
      male,
      female: kitFor(woman.scene, "female", man.animations),
    };
    return { kits, made: build(seats(), kits) };
  }, [seats, man, woman]);

  useEffect(() => {
    for (const s of made.slots) {
      s.sit.play();
      s.stand.play();
    }
    const stop = prepare(
      [],
      [
        ...castJobs(kits.male),
        ...castJobs(kits.female),
        () => fill(made, kits),
      ],
    );
    return () => {
      stop();
      for (const s of made.slots) {
        s.mixer.stopAllAction();
        s.as = -1;
        s.model.visible = false;
      }
      for (const sex of SEXES)
        for (const tier of TIERS) {
          const l = made.light?.[sex][tier];
          l?.mesh.removeFromParent();
          l?.dispose();
        }
      made.light = null;
    };
  }, [made, kits]);

  useFrame((state, dt) => {
    if (!made.light) return;
    made.frame++;
    const { shared, all } = made;
    const want = roar?.() ?? (venue ? eventAt(venue, showTime()).roar() : 0);
    made.roar += (want - made.roar) * Math.min(1, dt * 5);
    rise(shared.uUp.value, made.roar, Math.min(dt, 0.1));
    const time = state.clock.elapsedTime;
    shared.uTime.value = time;
    const { camera } = state;
    shared.uTo.value = [PLAYER.x, PLAYER.y + 1, PLAYER.z];
    // Watching from close by, the camera is out over the sand.
    const near =
      FIGHT.on &&
      Math.hypot(PLAYER.look[0] - PLAYER.x, PLAYER.look[2] - PLAYER.z) > 1;
    shared.uFrom.value = near
      ? shared.uTo.value
      : [camera.position.x, camera.position.y, camera.position.z];

    // Fewer on weaker devices. Chosen again as the camera moves or turns.
    const count = Math.floor(all.length * Math.max(0.35, PEOPLE_STATE.density));
    camera.getWorldDirection(ahead);
    if (
      Math.abs(count - made.shown) > all.length * 0.02 ||
      camera.position.distanceTo(made.eye) > 1.2 ||
      ahead.dot(made.ahead) < 0.985
    )
      choose(
        made,
        Math.abs(count - made.shown) > all.length * 0.02 ? count : made.shown,
        camera.position,
      );
    move(made, time);
  });

  return <primitive object={made.root} />;
}
