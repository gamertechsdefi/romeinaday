"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Color, type Group } from "three";
import { venueIn } from "../arena/venues";
import { WATER_LEVEL } from "../data/layout";
import { type Agent, allAgents, GROUP } from "../people/agents";
import { PEOPLE_STATE } from "../people/motion";
import Citizen, { newPose } from "../walk/Citizen";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";
import { dropHorse, herd } from "./herd";
import { SADDLE } from "./horse";
import { RIDERS } from "./riders-out";

/** So many at once, from this near, and followed until this far. */
const MOST = 4;
const NEAR = 105;
const FAR = 112;
/** The streets they use: other people's walks, if at least this long. */
const LONG = 55;
const OPEN = new Set<number>([GROUP.street, GROUP.road, GROUP.games]);
/** Out between these hours. */
const FROM = 6.2;
const TO = 19.5;

const CLOTHS = ["#7d3b2c", "#4d6378", "#8a7440", "#5c6b48"].map(
  (c) => new Color(c),
);
const LOOKS = Array.from({ length: MOST }, (_, i) => ({
  name: "A rider",
  sex: (i === 2 ? "female" : "male") as "female" | "male",
  skin: (i * 2) % 6,
  face: i + 1,
  hair: ["Hair_Forward", "Hair_Curls", "Hair_Plait", "Hair_Receding"][i % 4],
  hairColor: ["#2b1d14", "#5a3a22", "#3a2618", "#6e6a66"][i],
  origin: "",
}));

const PASSING = 1e6;

type Rider = {
  /** Which street, PASSING for a way of their own, or -1; how far along it, and which way they go. */
  way: number;
  path: [number, number][];
  s: number;
  dir: 1 | -1;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  /** What they like to go at. */
  pace: number;
};

/** The long, straight walks of the city's own people: open the whole way. */
function streets(agents: readonly Agent[]) {
  const seen = new Set<string>();
  return agents.filter((a) => {
    if (a.kind !== "person" || a.speed <= 0 || !OPEN.has(a.group)) return false;
    if (Math.hypot(a.bx - a.ax, a.bz - a.az) < LONG) return false;
    // One to a street.
    const key = `${Math.round((a.ax + a.bx) / 50)},${Math.round((a.az + a.bz) / 50)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function Body({ i, riders }: { i: number; riders: Rider[] }) {
  const group = useRef<Group>(null);
  const pose = useRef(newPose());
  const key = `rider${i}`;
  useEffect(() => () => dropHorse(key), [key]);
  useFrame((_, dt) => {
    const r = riders[i];
    const o = group.current;
    if (!o) return;
    o.visible = r.way >= 0;
    pose.current.away = r.way < 0;
    if (r.way < 0) return dropHorse(key);
    o.position.set(r.x, r.y, r.z);
    o.rotation.y = r.yaw;
    const p = pose.current;
    const h = herd().put(key, r, i * 2 + 4, Math.min(dt, 0.1));
    p.ride = 1;
    p.lift = SADDLE + h.rise;
    p.tilt = h.tilt;
  });
  return (
    <group ref={group} visible={false}>
      <Citizen
        pose={pose.current}
        character={LOOKS[i]}
        cloth={CLOTHS[i % CLOTHS.length]}
      />
    </group>
  );
}

/** People riding about their business, near the player, on this device alone. */
export default function Riders({ walk }: { walk: Walk }) {
  const [bodies, setBodies] = useState(0);
  const state = useMemo(
    () => ({
      agents: null as readonly Agent[] | null,
      ways: [] as Agent[],
      look: 0,
      riders: Array.from(
        { length: MOST },
        (_, i): Rider => ({
          way: -1,
          path: [],
          s: 0,
          dir: 1,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          speed: 0,
          pace: [2.6, 3.8, 2.2, 4.2][i],
        }),
      ),
    }),
    [],
  );
  useEffect(
    () => () => {
      RIDERS.out = 0;
    },
    [],
  );

  useEffect(() => {
    // For tests in development, like `__walk`.
    if (process.env.NODE_ENV !== "production")
      Object.assign(window, { __riders: state.riders });
  }, [state]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const agents = allAgents();
    if (!agents.length || !PLAYER.placed) return;
    if (agents !== state.agents) {
      state.agents = agents;
      state.ways = streets(agents);
      for (const r of state.riders) r.way = -1;
    }
    const { hour, density } = PEOPLE_STATE;
    const open =
      hour > FROM && hour < TO && !venueIn(PLAYER.x, PLAYER.z)
        ? density < 0.7
          ? 3
          : MOST
        : 0;
    state.riders.forEach((r, i) => {
      if (r.way < 0) return;
      ride(r, walk, dt);
      const d = Math.hypot(r.x - PLAYER.x, r.z - PLAYER.z);
      if (i >= open || d > FAR) r.way = -1;
    });
    state.look -= dt;
    if (state.look <= 0) {
      state.look = 0.7;
      const i = state.riders.findIndex((r, k) => r.way < 0 && k < open);
      const r = state.riders[i];
      // The first two come right by; the others keep to the streets.
      if (
        r &&
        ((i < 2 && (pass(r, walk) || pass(r, walk) || pass(r, walk))) ||
          enter(r, state.ways, state.riders))
      )
        setBodies((n) => Math.max(n, i + 1));
    }
    RIDERS.out = state.riders.filter((r) => r.way >= 0).length;
  });

  return (
    <Suspense fallback={null}>
      {Array.from({ length: bodies }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they are their number
        <Body key={i} i={i} riders={state.riders} />
      ))}
    </Suspense>
  );
}

/** Out of the distance, on whichever free street leads nearest the player. */
function enter(r: Rider, ways: Agent[], all: Rider[]) {
  let best = NEAR;
  ways.forEach((a, k) => {
    const dx = a.bx - a.ax;
    const dz = a.bz - a.az;
    const len = Math.hypot(dx, dz);
    const off = (s: number) =>
      Math.hypot(
        a.ax + (dx * s) / len - PLAYER.x,
        a.az + (dz * s) / len - PLAYER.z,
      );
    // Where on it they come nearest, and how near; not always the same one.
    const s0 =
      ((PLAYER.x - a.ax) * dx + (PLAYER.z - a.az) * dz) / Math.max(1, len);
    const by = Math.max(0, Math.min(len, s0));
    const near = off(by) + Math.random() * 25;
    if (near >= best || all.some((o) => o.way === k)) return;
    // Starting neither under the player's nose nor too far.
    for (let i = 0; i <= 6; i++) {
      const s = (len * i) / 6;
      const d = off(s);
      if (d < 50 || d > NEAR) continue;
      best = near;
      r.way = k;
      r.s = s;
      r.dir = by >= s ? 1 : -1;
      break;
    }
  });
  if (r.way < 0) return false;
  const a = ways[r.way];
  r.path = [
    [a.ax, a.az],
    [a.bx, a.bz],
  ];
  start(r);
  return true;
}

/**
 * Through the square or street the player is in: in at one open end of it, by
 * them at a few metres, and out at another.
 */
function pass(r: Rider, walk: Walk) {
  const beside = Math.random() * Math.PI * 2;
  const mx = PLAYER.x + Math.sin(beside) * 5;
  const mz = PLAYER.z + Math.cos(beside) * 5;
  const y = PLAYER.y;
  if (
    walk.clearance(
      PLAYER.x,
      y + 1.2,
      PLAYER.z,
      mx - PLAYER.x,
      0,
      mz - PLAYER.z,
      1.2,
    ) < 1.2
  )
    return false;
  const ends: { x: number; z: number; a: number; d: number }[] = [];
  const turn = Math.random() * Math.PI;
  for (let i = 0; i < 16; i++) {
    const a = turn + (i / 16) * Math.PI * 2;
    const sx = Math.sin(a);
    const sz = Math.cos(a);
    // As far as horse and rider can go: no wall, no steep bank, no water.
    let d = 0;
    let at = y;
    while (d < 90) {
      const x = mx + sx * d;
      const z = mz + sz * d;
      if (walk.clearance(x, at + 1.2, z, sx, 0, sz, 9.5) < 9.4) break;
      const next = walk.floor(x + sx * 8, at, z + sz * 8, 1.8, 2.5);
      if (
        next === null ||
        Math.abs(next - at) > 1.6 ||
        next < WATER_LEVEL + 0.5
      )
        break;
      at = next;
      d += 8;
    }
    if (d >= 40) ends.push({ x: mx + sx * d, z: mz + sz * d, a, d });
  }
  const from = ends[0];
  // On, more or less: not back the way they came.
  const to = ends.find((e) => from && Math.cos(e.a - from.a) < -0.2);
  if (!from || !to) return false;
  r.way = PASSING;
  r.path = [
    [from.x, from.z],
    [mx, mz],
    [to.x, to.z],
  ];
  r.s = Math.max(0, from.d - 70);
  r.dir = 1;
  start(r);
  return true;
}

function start(r: Rider) {
  const p = along(r.path, r.s);
  r.x = p.x;
  r.z = p.z;
  r.y = groundAt(p.x, p.z);
  r.yaw = Math.atan2(p.dx * r.dir, p.dz * r.dir);
  r.speed = r.pace;
}

const spot = { x: 0, z: 0, dx: 0, dz: 1, len: 0 };
/** The point `s` metres along a way, which way it runs there, and its length. */
function along(path: [number, number][], s: number) {
  let left = s;
  let found = false;
  spot.len = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const dx = path[i][0] - ax;
    const dz = path[i][1] - az;
    const l = Math.hypot(dx, dz) || 1;
    spot.len += l;
    if (found) continue;
    if (left <= l || i === path.length - 1) {
      const k = Math.min(1, left / l);
      Object.assign(spot, {
        x: ax + dx * k,
        z: az + dz * k,
        dx: dx / l,
        dz: dz / l,
      });
      found = true;
    }
    left -= l;
  }
  return spot;
}

function ride(r: Rider, walk: Walk, dt: number) {
  const p = along(r.path, r.s);
  const { len } = p;
  // Round at the end of it.
  if (r.s < 3 && r.dir < 0) r.dir = 1;
  else if (r.s > len - 3 && r.dir > 0) r.dir = -1;
  const want = Math.atan2(p.dx * r.dir, p.dz * r.dir);
  const off = Math.atan2(Math.sin(want - r.yaw), Math.cos(want - r.yaw));
  r.yaw += Math.max(-1.7 * dt, Math.min(1.7 * dt, off));
  // They pull up for anyone in the way.
  const px = PLAYER.x - r.x;
  const pz = PLAYER.z - r.z;
  const ahead = px * Math.sin(r.yaw) + pz * Math.cos(r.yaw);
  const aside = Math.abs(px * Math.cos(r.yaw) - pz * Math.sin(r.yaw));
  const held = ahead > 0 && ahead < 2.4 + r.speed * 0.8 && aside < 1.1;
  const pace = held ? 0 : r.pace * Math.max(0.15, Math.cos(off));
  r.speed += Math.max(-7 * dt, Math.min(2.5 * dt, pace - r.speed));
  r.s = Math.max(
    0,
    Math.min(len, r.s + r.dir * r.speed * Math.max(0, Math.cos(off)) * dt),
  );
  along(r.path, r.s);
  r.x = spot.x;
  r.z = spot.z;
  const ground = groundAt(r.x, r.z);
  const y = walk.floor(r.x, Math.max(ground, r.y), r.z, 1.2, 3) ?? ground;
  r.y = Math.abs(y - r.y) > 1.5 ? y : r.y + (y - r.y) * Math.min(1, dt * 9);
}
