/**
 * The bathing halls one can go into, as numbers: at the Baths of Caracalla
 * and of Diocletian, in the garden before the great block, three rooms in a
 * row as every Roman bath had them: the cold (frigidarium), the warm
 * (tepidarium) and the hot (caldarium), each with its pool. No three.js: the
 * server reads who is in which water.
 *
 * Its own frame: metres, the rooms side by side along x, the door at +z.
 */
import { FOOTPRINTS, footprintDistance } from "../data/footprints";
import { groundAt } from "../world/heightfield";

export const ROOM = 14;
export const HALF_X = ROOM * 1.5;
export const HALF_Z = 9;
export const HIGH = 8;
/** The floor, above the garden: the pools are let down into it. */
export const FLOOR = 1.25;
/** The pools: from their room's middle, and the water's top and bed. */
export const POOL = { x: 4.4, z0: -7.2, z1: 1.6 };
export const WATER = FLOOR - 0.22;
export const BED = 0.12;
/** The two steps down into each, at its front. */
export const TREADS = [0.42, 0.8];
export const TREAD = 0.55;
/** The way in. */
export const DOOR_W = 3.4;

export type RoomId = "cold" | "warm" | "hot";
export const ROOMS: { id: RoomId; name: string; x: number }[] = [
  { id: "cold", name: "The cold room, frigidarium", x: -ROOM },
  { id: "warm", name: "The warm room, tepidarium", x: 0 },
  { id: "hot", name: "The hot room, caldarium", x: ROOM },
];

export type Baths = {
  id: "caracalla" | "diocletian";
  name: string;
  x: number;
  y: number;
  z: number;
  /** Turns the frame's +z to the way the door looks. */
  yaw: number;
};

export const BATHS: Baths[] = (
  [
    ["caracalla", "The Baths of Caracalla", 101],
    ["diocletian", "The Baths of Diocletian", 127],
  ] as const
).flatMap(([id, name, out]) => {
  const f = FOOTPRINTS.find((p) => p.id === id);
  if (!f) return [];
  const x = f.x - out * Math.sin(f.rot);
  const z = f.z + out * Math.cos(f.rot);
  // The garden is laid 0.2 m over the levelled ground.
  return [{ id, name, x, z, y: groundAt(f.x, f.z) + 0.2, yaw: -f.rot }];
});

export function bathsToWorld(b: Baths, x: number, z: number) {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return { x: b.x + x * c + z * s, z: b.z - x * s + z * c };
}
function toLocal(b: Baths, x: number, z: number) {
  const dx = x - b.x;
  const dz = z - b.z;
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** The bathing hall someone at (x, z) is in, if any. */
export function inBaths(x: number, z: number) {
  for (const b of BATHS) {
    if (Math.abs(b.x - x) > 40 || Math.abs(b.z - z) > 40) continue;
    const p = toLocal(b, x, z);
    if (Math.abs(p.x) < HALF_X && Math.abs(p.z) < HALF_Z) return b;
  }
  return null;
}

/** A height just above the floor there, under the roof. */
export function bathsFloor(x: number, z: number) {
  const b = inBaths(x, z);
  return b ? b.y + FLOOR + 1.5 : undefined;
}

/** The room whose water they are in, if any. */
export function poolAt(x: number, z: number): RoomId | null {
  const b = inBaths(x, z);
  if (!b) return null;
  const p = toLocal(b, x, z);
  if (p.z < POOL.z0 || p.z > POOL.z1 - TREAD) return null;
  const room = ROOMS.find((r) => Math.abs(p.x - r.x) < POOL.x);
  return room?.id ?? null;
}
export function roomAt(x: number, z: number) {
  const b = inBaths(x, z);
  if (!b) return null;
  const p = toLocal(b, x, z);
  return ROOMS.find((r) => Math.abs(p.x - r.x) <= ROOM / 2) ?? null;
}

/** By the door, inside: ready to go out again. */
export function atDoor(x: number, z: number) {
  const b = inBaths(x, z);
  if (!b) return false;
  const p = toLocal(b, x, z);
  return p.z > HALF_Z - 3.2 && Math.abs(p.x) < DOOR_W;
}

/** Outside the walls of either baths, near enough to be let in. */
export function byBaths(x: number, z: number) {
  if (inBaths(x, z)) return null;
  for (const b of BATHS) {
    const f = FOOTPRINTS.find((p) => p.id === b.id);
    if (f && footprintDistance(f, x, z) < 16) return b;
  }
  return null;
}

/** Where one comes in: before the pools, facing the warm one. */
export function bathsDoor(b: Baths) {
  const at = bathsToWorld(b, 0, HALF_Z - 2.6);
  return { ...at, y: b.y + FLOOR + 1.2, yaw: b.yaw + Math.PI };
}

/** What each second in the water does. */
export const RESTS = 0.9;
export const MENDS = 1.5;
/** So long in each room's water, seconds, and it counts. */
export const SOAK_S = 6;
/** All three in a day: fresh as the morning. */
export const FRESH = 20;
export const BIT: Record<RoomId, number> = { cold: 1, warm: 2, hot: 4 };
export const ALL = 7;
