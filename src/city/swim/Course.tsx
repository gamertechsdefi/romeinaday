"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from "three";
import Stands from "../arena/Stands";
import {
  CLOTHES,
  FEET_FORWARD,
  type Sitter,
  shuffle,
  sitter,
  steady,
} from "../arena/seating";
import type { Character } from "../life/model";
import { serverNow } from "../net/presence";
import { CLOTH } from "../people/identity";
import Citizen, { newPose, type Pose } from "../walk/Citizen";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";
import {
  ACROSS,
  awayFrom,
  FLOATS_AT,
  HALF,
  HOME,
  JETTY,
  LENGTH,
  STARTER,
  STEPS,
  toWorld,
} from "./place";
import { fieldOf, SEXES, swum } from "./race";
import { leaveRace, swimNow } from "./state";

/** Bodies are drawn from this near. */
const NEAR = 170;
const WOOD = new MeshStandardMaterial({ color: "#7b5a3a", roughness: 0.95 });
const DARK = new MeshStandardMaterial({ color: "#4d3724", roughness: 0.95 });
const STONE = new MeshStandardMaterial({ color: "#c2b59a", roughness: 0.92 });
const CORK = new MeshStandardMaterial({ color: "#d8b98a", roughness: 0.9 });
const RED = new MeshStandardMaterial({ color: "#b3321f", roughness: 0.7 });
const FLAG = new MeshStandardMaterial({
  color: "#b3321f",
  roughness: 0.8,
  side: DoubleSide,
});
const LIMBS = ["#5b6e88", "#9c4a36", "#c29a4a", "#6b7a50", "#b8786a"];

const m = new Matrix4();

/** Everything that stands still, in the course's own frame: x is v, z is u. */
function build(walk: Walk) {
  const root = new Group();
  root.name = "swimming-race";
  const at = toWorld(0, 0);
  root.position.set(at.x, 0, at.z);
  // Its z looks across the river; x then runs one way or the other along it.
  root.rotation.y = ACROSS;
  const one = toWorld(0, 1);
  const side = Math.sign(
    (one.x - at.x) * Math.cos(ACROSS) - (one.z - at.z) * Math.sin(ACROSS),
  );

  const unit = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const box = (
    of: MeshStandardMaterial,
    u: number,
    v: number,
    y: number,
    size: { w: number; h: number; d: number },
    solid = false,
  ) => {
    const b = new Mesh(unit, of);
    b.position.set(v * side, y, u);
    b.scale.set(size.w, size.h, size.d);
    b.castShadow = true;
    b.receiveShadow = true;
    root.add(b);
    if (solid) walk.block({ ...toWorld(u, v), y, yaw: ACROSS }, size);
  };

  // The jetty: a deck of planks on posts, down to the bed of the river.
  const long = JETTY.u1 - JETTY.u0;
  const mid = (JETTY.u0 + JETTY.u1) / 2;
  const planks = Math.round(long / 0.6);
  const deck = new InstancedMesh(unit, WOOD, planks);
  for (let i = 0; i < planks; i++)
    deck.setMatrixAt(
      i,
      m
        .makeScale(JETTY.w, 0.12, long / planks - 0.05)
        .setPosition(
          JETTY.v * side,
          JETTY.top - 0.12,
          JETTY.u0 + ((i + 0.5) * long) / planks,
        ),
    );
  deck.castShadow = true;
  deck.receiveShadow = true;
  root.add(deck);
  for (const s of [-1, 1]) {
    box(DARK, mid, JETTY.v + s * (JETTY.w / 2 - 0.2), JETTY.top - 0.4, {
      w: 0.22,
      h: 0.28,
      d: long,
    });
    for (let u = JETTY.u1 - 0.3; u > JETTY.u0 + 6; u -= 4.4)
      box(DARK, u, JETTY.v + s * (JETTY.w / 2 - 0.02), -5, {
        w: 0.26,
        h: 5.5 + JETTY.top,
        d: 0.26,
      });
  }
  // Solid right down, so nobody swims in under it.
  walk.block(
    { ...toWorld(mid, JETTY.v), y: -3, yaw: ACROSS },
    { w: JETTY.w, h: 3 + JETTY.top, d: long },
  );

  // Steps to watch from.
  const width = STEPS.v1 - STEPS.v0;
  const middle = (STEPS.v0 + STEPS.v1) / 2;
  const foot = toWorld(STEPS.u, middle);
  const base = Math.max(0.3, groundAt(foot.x, foot.z) - 0.15);
  const roll = steady(23);
  const seats: Sitter[] = [];
  for (let r = 0; r < STEPS.rows; r++) {
    const u = STEPS.u - (r + 0.5) * STEPS.deep;
    const top = base + (r + 1) * STEPS.high;
    box(
      STONE,
      u,
      middle,
      -1.5,
      { w: width, h: top + 1.5, d: STEPS.deep },
      true,
    );
    for (let v = STEPS.v0 + 0.5; v < STEPS.v1; v += 0.7) {
      if (roll() < 0.3) continue;
      const cloth = CLOTHES[1 + (r % 3)];
      seats.push(
        sitter(
          { x: v * side, y: top, z: u },
          0,
          { fore: STEPS.deep / 2 + FEET_FORWARD, drop: STEPS.high },
          cloth[Math.floor(roll() * cloth.length)],
          0.4,
          roll,
        ),
      );
    }
  }

  // The ropes: corks to start and finish at, and red floats to turn at.
  const ropes = [0, LENGTH].map((u, far) => {
    const g = new Group();
    g.position.z = u;
    const n = far ? 14 : 27;
    const floats = new InstancedMesh(
      new SphereGeometry(far ? 0.42 : 0.2, 12, 8),
      far ? RED : CORK,
      n,
    );
    for (let i = 0; i < n; i++)
      floats.setMatrixAt(
        i,
        m.makeTranslation(-HALF + (i * 2 * HALF) / (n - 1), 0.05, 0),
      );
    floats.castShadow = true;
    const line = new Mesh(
      new CylinderGeometry(0.03, 0.03, HALF * 2, 5).rotateZ(Math.PI / 2),
      DARK,
    );
    line.position.y = 0.04;
    g.add(floats, line);
    for (const s of [-1, 1]) {
      const pole = new Mesh(new CylinderGeometry(0.06, 0.08, 6, 7), DARK);
      pole.position.set(s * (HALF + 0.4), far ? 1.2 : 0.6, 0);
      const tub = new Mesh(new CylinderGeometry(0.5, 0.42, 0.9, 12), WOOD);
      tub.position.set(s * (HALF + 0.4), 0.05, 0);
      const flag = new Mesh(new PlaneGeometry(1.5, 0.9), FLAG);
      flag.position.set(s * (HALF + 0.4) + 0.78, far ? 3.7 : 3.1, 0);
      pole.castShadow = true;
      g.add(pole, tub, flag);
    }
    root.add(g);
    return g;
  });

  // The starter's cloth, held up until they are off.
  const mast = new Mesh(new CylinderGeometry(0.05, 0.07, 4.6, 7), DARK);
  mast.position.set((STARTER.v - 1) * side, JETTY.top + 2.3, STARTER.u + 1);
  const cloth = new Mesh(new PlaneGeometry(1.3, 1.5), FLAG);
  cloth.position.set((STARTER.v - 1) * side, JETTY.top + 3.7, STARTER.u + 1.06);
  root.add(mast, cloth);
  return { root, ropes, cloth, seats: shuffle(seats, roll), side };
}

const face = (i: number, sex: Character["sex"]): Character => ({
  name: "Swimmer",
  sex,
  skin: [2, 1, 4, 3, 0][i % 5],
  face: i % 5,
  hair: sex === "male" ? "Hair_Buzzed" : "Hair_Knot",
  hairColor: ["#2b1d14", "#4a2f1c", "#1d1512", "#6b4526", "#3a2416"][i % 5],
  origin: "",
});
const FACES = SEXES.map((sex, i) => face(i, sex));
const CLOTHS = LIMBS.map((c) => new Color(c));
const OFFICIAL = face(1, "male");
const WHITE = new Color(CLOTH.white);

/** Where one of the five is, and how they hold themselves. */
function set(g: Group, pose: Pose, i: number) {
  const { heat } = swimNow();
  if (!heat) {
    // Between heats: waiting their turn on the jetty.
    const at = toWorld(-8 - i * 1.5, JETTY.v + (i % 2 ? 0.8 : -0.7));
    g.position.set(at.x, JETTY.top, at.z);
    g.rotation.y = ACROSS + (i % 2 ? 0.7 : -0.5);
    pose.swim = false;
    pose.speed = 0;
    return;
  }
  const s = fieldOf(heat.heat)[i];
  const t = (serverNow() - heat.start) / 1000;
  const far = swum(s, t);
  const back = far > LENGTH;
  const home = far >= LENGTH * 2;
  // Fanning out a little at the far end, so as not to turn in one another.
  const u = back ? LENGTH * 2 - far : far;
  const at = toWorld(home ? -1.2 : u, s.lane);
  g.position.set(at.x, FLOATS_AT + 0.03 * Math.sin(t * 1.7 + i), at.z);
  const want = back && !home ? HOME : ACROSS;
  const off = Math.atan2(
    Math.sin(want - g.rotation.y),
    Math.cos(want - g.rotation.y),
  );
  g.rotation.y += off * 0.12;
  pose.swim = true;
  pose.speed = t <= 0 || home ? 0 : (LENGTH * 2) / s.time;
}

function Rival({ i }: { i: number }) {
  const group = useRef<Group>(null);
  const pose = useRef(newPose());
  useFrame(() => {
    if (group.current) set(group.current, pose.current, i);
  });
  return (
    <group ref={group}>
      <Citizen pose={pose.current} character={FACES[i]} cloth={CLOTHS[i]} />
    </group>
  );
}

function Starter() {
  const pose = useRef(newPose());
  const at = toWorld(STARTER.u, STARTER.v);
  return (
    <group
      position={[at.x, JETTY.top, at.z]}
      rotation-y={ACROSS + Math.PI * 0.5}
    >
      <Citizen pose={pose.current} character={OFFICIAL} cloth={WHITE} />
    </group>
  );
}

/** Louder as the player comes home. */
function roar() {
  const { race, result } = swimNow();
  if (result) return result.place !== null && result.place < 4 ? 1 : 0.5;
  if (!race || serverNow() < race.start) return 0;
  return race.turned && race.u < 25 ? 0.9 : 0.25;
}

/** The race over the Tiber: its ropes, its jetty, the five, and the crowd. */
export default function Course({ walk }: { walk: Walk }) {
  const made = useMemo(() => build(walk), [walk]);
  const [near, setNear] = useState(false);
  const seats = useMemo(() => () => made.seats, [made]);
  useEffect(
    () => () => {
      made.root.traverse((o) => {
        if (o instanceof Mesh) o.geometry.dispose();
      });
    },
    [made],
  );
  useFrame(({ clock }) => {
    const is = awayFrom(PLAYER.x, PLAYER.z) < NEAR;
    if (is !== near) setNear(is);
    const t = clock.elapsedTime;
    made.ropes.forEach((g, i) => {
      g.position.y = 0.04 * Math.sin(t * 1.3 + i * 2);
    });
    const { heat, race, result } = swimNow();
    const now = serverNow();
    const up = !heat || now < heat.start ? 1 : 0;
    const c = made.cloth;
    c.position.y += (JETTY.top + (up ? 3.7 : 0.9) - c.position.y) * 0.18;
    // Everyone is home, or gone home: the five climb out.
    if (heat && !race && !result) {
      const last = Math.max(...fieldOf(heat.heat).map((s) => s.time));
      if (now > heat.start + (last + 6) * 1000) leaveRace();
    }
  });
  return (
    <>
      <primitive object={made.root}>
        <Stands seats={seats} roar={roar} />
      </primitive>
      {near && (
        <>
          {SEXES.map((_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: five lanes, always the same
            <Rival key={i} i={i} />
          ))}
          <Starter />
        </>
      )}
    </>
  );
}
