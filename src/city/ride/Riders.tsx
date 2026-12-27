"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Color, type Group } from "three";
import { venueIn } from "../arena/venues";
import { rodeDown } from "../crime/brawl";
import { WATER_LEVEL } from "../data/layout";
import { bleed } from "../fx/blood";
import { type Agent, allAgents, GROUP } from "../people/agents";
import { PEOPLE_STATE } from "../people/motion";
import Citizen, { newPose } from "../walk/Citizen";
import { GIRTH, HORSE_BODY, stands, takeKnocks } from "../walk/contact";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";
import { flee } from "./flee";
import { dropHorse, herd } from "./herd";
import { HORSE, SADDLE } from "./horse";
import { RIDERS, RISES_S, type RiderOut, unseat } from "./riders-out";
import { riderCoat } from "./snatch";
import {
  ABROAD,
  ASIDE,
  advance,
  along,
  everyone,
  type Going,
  gap,
  type Rides,
} from "./steer";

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

type Rider = Rides &
  RiderOut & {
    /** Which street, PASSING for a way of their own, or -1. */
    way: number;
  };
/** Ridden into at this pace, they lose their seat, metres per second. */
const UNSEATS = 5;
/** Without a horse they are gone, once so far away. */
const GONE = 60;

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
    p.fallen = r.down > RISES_S;
    if (r.taken) {
      // It is the player's now (Walker.tsx draws it), and they are on foot.
      dropHorse(key);
      p.ride = 0;
      p.lift = 0;
      p.tilt = 0;
      p.speed = r.down > 0 ? 0 : r.speed;
      return;
    }
    p.speed = 0;
    const h = herd().put(key, r, riderCoat(i), Math.min(dt, 0.1));
    // Thrown: on the ground beside it, and then up again.
    const seat = r.down > 0 ? 0 : 1;
    p.ride += (seat - p.ride) * Math.min(1, dt * (seat ? 5 : 9));
    if (Math.abs(seat - p.ride) < 0.01) p.ride = seat;
    const by = (1 - p.ride) * 1.05 * r.off;
    o.position.x += Math.cos(r.yaw) * by;
    o.position.z -= Math.sin(r.yaw) * by;
    p.lift = (SADDLE + h.rise) * p.ride;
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
          on: false,
          down: 0,
          off: 1,
          taken: false,
          path: [],
          s: 0,
          dir: 1,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          speed: 0,
          pace: [2.6, 3.8, 2.2, 4.2][i],
          side: 0,
          aim: 0,
          gait: 1,
          heading: 0,
          look: i * 0.05,
          stuck: 0,
          jam: 0,
        }),
      ),
    }),
    [],
  );
  useEffect(
    () => () => {
      RIDERS.out = 0;
      RIDERS.all = [];
      for (let i = 0; i < MOST; i++) ABROAD.delete(`rider${i}`);
    },
    [],
  );

  useEffect(() => {
    RIDERS.all = state.riders;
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
      state.riders.forEach((r, i) => {
        r.way = -1;
        ABROAD.delete(`rider${i}`);
      });
    }
    const { hour, density } = PEOPLE_STATE;
    const open =
      hour > FROM && hour < TO && !venueIn(PLAYER.x, PLAYER.z)
        ? density < 0.7
          ? 3
          : MOST
        : 0;
    for (const k of takeKnocks("rider"))
      if (HORSE.riding && k.speed > UNSEATS) {
        const i = Number(k.who.slice(5));
        const r = state.riders[i];
        if (unseat(i, k.nx, k.nz)) {
          bleed(r.x, r.y + 1.5, r.z, k.nx, k.nz, 0.5);
          rodeDown(k.speed, false);
        }
      }
    state.riders.forEach((r, i) => {
      r.on = r.way >= 0;
      if (r.way < 0) return;
      r.down = Math.max(0, r.down - dt);
      if (r.taken) onFoot(r, `rider${i}`, walk, dt);
      else ride(r, `rider${i}`, walk, dt);
      const d = Math.hypot(r.x - PLAYER.x, r.z - PLAYER.z);
      if (i >= open || d > (r.taken ? GONE : FAR)) {
        r.way = -1;
        ABROAD.delete(`rider${i}`);
      }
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
          enter(r, state.ways, state.riders)) &&
        settle(r, walk)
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
    // Cut short since (walk/mend.ts).
    if (len < LONG) return;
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
      // And not along a wall.
      const beside = (s: number, on: number) =>
        walk.clearance(
          x + sx * on,
          at + 1.2,
          z + sz * on,
          sz * s,
          0,
          -sx * s,
          1,
        );
      if ([0, 4, 8].some((on) => beside(1, on) < 0.9 || beside(-1, on) < 0.9))
        break;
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
  r.heading = Math.atan2(p.dx, p.dz);
  r.side = 0;
  r.aim = 0;
  r.gait = 1;
  r.stuck = 0;
  r.jam = 0;
  r.down = 0;
  r.taken = false;
}

/** Clear of the walls from the start; and not on top of anyone. */
function settle(r: Rider, walk: Walk) {
  const [left, right] = room(r, walk);
  r.side =
    left + right < 0 ? (right - left) / 2 : Math.max(-left, Math.min(right, 0));
  r.aim = r.side;
  r.x -= Math.cos(r.heading) * r.side;
  r.z += Math.sin(r.heading) * r.side;
  if (everyone("", others).every((g) => gap(r.x, r.z, r.yaw, g) > 1))
    return true;
  r.way = -1;
  return false;
}

const GOING = { turn: 0, fore: HORSE_BODY.fore, aft: HORSE_BODY.aft };
const others: Going[] = [];

/** Their horse is gone: up again, and away. */
function onFoot(r: Rider, key: string, walk: Walk, dt: number) {
  ABROAD.delete(key);
  if (r.down > 0) return;
  flee(r, walk, dt);
  if (Math.hypot(r.x - PLAYER.x, r.z - PLAYER.z) < 6)
    stands(key, r.x, r.y, r.z, { r: GIRTH, fore: 0, aft: 0, yaw: r.yaw });
}

function ride(r: Rider, key: string, walk: Walk, dt: number) {
  // Round carts and litters, one another, the watch, and the players.
  everyone(key, others);
  others.push(
    HORSE.riding
      ? {
          ...GOING,
          x: PLAYER.x,
          z: PLAYER.z,
          yaw: HORSE.yaw,
          pace: HORSE.speed,
          r: HORSE_BODY.r,
        }
      : {
          x: PLAYER.x,
          z: PLAYER.z,
          yaw: 0,
          pace: 0,
          turn: 0,
          fore: 0,
          aft: 0,
          r: 0.45,
        },
  );
  const px = PLAYER.x - r.x;
  const pz = PLAYER.z - r.z;
  const ahead = px * Math.sin(r.yaw) + pz * Math.cos(r.yaw);
  const aside = Math.abs(px * Math.cos(r.yaw) - pz * Math.sin(r.yaw));
  const held = ahead > 0 && ahead < 2.4 + r.speed * 0.8 && aside < 1.1;
  // Without its rider the horse stands where it is.
  if (r.down > 0) r.speed = 0;
  else advance(r, others, () => room(r, walk), held, dt);
  ABROAD.set(key, {
    ...GOING,
    x: r.x,
    z: r.z,
    yaw: r.yaw,
    pace: r.speed,
    r: HORSE_BODY.r,
    waited: true,
  });
  const ground = groundAt(r.x, r.z);
  const y = walk.floor(r.x, Math.max(ground, r.y), r.z, 1.2, 3) ?? ground;
  r.y = Math.abs(y - r.y) > 1.5 ? y : r.y + (y - r.y) * Math.min(1, dt * 9);
}

/** How far a horse may leave its line, to the left and to the right of it:
 * short of walls, water and banks, here and a little further on. */
function room(r: Rider, walk: Walk): [number, number] {
  const out = [ASIDE, ASIDE];
  for (const on of [0, 2.5, 5]) {
    const p = along(r.path, Math.max(0, r.s + r.dir * on));
    const { x, z, dx, dz } = p;
    const y = walk.floor(x, r.y, z, 1.8, 3) ?? groundAt(x, z);
    for (const [k, s] of [
      [0, -1],
      [1, 1],
    ] as const) {
      const wall =
        walk.clearance(x, y + 1.2, z, -dz * s, 0, dx * s, ASIDE + 0.8) - 0.75;
      out[k] = Math.min(out[k], wall);
      for (const d of [1.3, 2.7, 4]) {
        if (d - 1.3 >= out[k]) break;
        const fx = x - dz * s * d;
        const fz = z + dx * s * d;
        const f = walk.floor(fx, y, fz, 1.8, 3) ?? groundAt(fx, fz);
        if (Math.abs(f - y) > 0.45 * d + 0.3 || f < WATER_LEVEL + 0.5) {
          out[k] = Math.max(0, d - 1.3);
          break;
        }
      }
    }
  }
  return [out[0], out[1]];
}
