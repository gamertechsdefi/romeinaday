/**
 * Artifact: the city's museum. A hall on the
 * slope above the Colosseum, its door facing the valley: inside,
 * the great screen, exhibits that send them out to the
 * monuments and framed placements for advertising on the walls.
 *
 * One plan, shared by the building (landmarks/artifact.ts), the ad boards
 * and placards (Museum.tsx) and what E does inside (interact.ts). Local
 * frame: metres, origin at the footprint's centre on the levelled ground,
 * +z out through the door.
 */
import { bathsFloor } from "../baths/plan";
import { FOOTPRINTS, type Footprint } from "../data/footprints";
import { roomFloor } from "../homes/plan";
import { groundAt } from "../world/heightfield";

export const MUSEUM = FOOTPRINTS.find((f) => f.id === "artifact") as Footprint;

/** The hall's inside: x from -HALL_X to HALL_X, z from -HALL_Z to HALL_Z. */
export const HALL_X = 22;
export const HALL_Z = 13;
export const WALL = 0.8;
/** The floor stands on a podium this high, climbed by the front steps. */
export const FLOOR = 0.6;
export const HEIGHT = 11;
/** The door in the front wall: half its width, and its height. */
export const DOOR_HALF = 3.5;
export const DOOR_HEIGHT = 6.5;
/** The portico before the door: its depth, and its columns' height. */
export const PORTICO = 5.5;
export const COLUMN = 9;
/** The skylight down the middle of the roof: half its width. */
export const SKYLIGHT_HALF = 4;

export type AdSize = "16x9" | "9x16" | "1x1" | "8x1";

/** Each size's frame on the wall, metres (and the image it wants, pixels). */
export const AD_SIZES: Record<
  AdSize,
  { w: number; h: number; px: [number, number]; label: string }
> = {
  "16x9": { w: 12.8, h: 7.2, px: [1920, 1080], label: "16:9" },
  "9x16": { w: 2.7, h: 4.8, px: [1080, 1920], label: "9:16" },
  "1x1": { w: 3.6, h: 3.6, px: [1080, 1080], label: "1:1" },
  // Round the sand of the Colosseum (arena/wall.ts): large, to be read from
  // the seats across it. Along the barrier of the Circus they are 16 by 2
  // (circus/track.ts).
  "8x1": { w: 24, h: 3, px: [2048, 256], label: "8:1" },
};

/**
 * A placement on a wall: its centre in the local frame (y above the floor),
 * and which way its face looks (the inward normal of its wall).
 */
export type AdSlot = {
  id: string;
  size: AdSize;
  x: number;
  y: number;
  z: number;
  /** Unit normal, the way the picture faces. */
  nx: number;
  nz: number;
};

const back = -HALL_Z;
const side = HALL_X;
const front = HALL_Z;

export const AD_SLOTS: AdSlot[] = [
  // The great screen on the back wall, facing the door.
  { id: "hall-screen", size: "16x9", x: 0, y: 5.8, z: back, nx: 0, nz: 1 },
  // Down the west wall.
  { id: "west-1", size: "9x16", x: -side, y: 3.8, z: -7, nx: 1, nz: 0 },
  { id: "west-2", size: "1x1", x: -side, y: 3.6, z: 0, nx: 1, nz: 0 },
  { id: "west-3", size: "9x16", x: -side, y: 3.8, z: 7, nx: 1, nz: 0 },
  // Down the east wall.
  { id: "east-1", size: "1x1", x: side, y: 3.6, z: -7, nx: -1, nz: 0 },
  { id: "east-2", size: "9x16", x: side, y: 3.8, z: 0, nx: -1, nz: 0 },
  { id: "east-3", size: "1x1", x: side, y: 3.6, z: 7, nx: -1, nz: 0 },
  // Either side of the door, facing in.
  { id: "door-west", size: "1x1", x: -12, y: 3.6, z: front, nx: 0, nz: -1 },
  { id: "door-east", size: "1x1", x: 12, y: 3.6, z: front, nx: 0, nz: -1 },
];

/** An exhibit: a model of a monument on a plinth; E goes there. */
export type Exhibit = {
  /** A destination id (life/travel.ts). */
  to: string;
  name: string;
  /** What stands on the plinth, roughly. */
  model: "ring" | "dome" | "track" | "temple" | "baths" | "court";
  x: number;
  z: number;
};

export const EXHIBITS: Exhibit[] = [
  {
    to: "landmark:colosseum",
    name: "The Colosseum",
    model: "ring",
    x: -15,
    z: 1,
  },
  {
    to: "landmark:forum",
    name: "The Roman Forum",
    model: "temple",
    x: -10,
    z: 1,
  },
  {
    to: "landmark:pantheon",
    name: "The Pantheon",
    model: "dome",
    x: -15,
    z: 7,
  },
  {
    to: "landmark:circus",
    name: "Circus Maximus",
    model: "track",
    x: 15,
    z: 1,
  },
  {
    to: "landmark:caracalla",
    name: "Baths of Caracalla",
    model: "baths",
    x: 10,
    z: 1,
  },
  {
    to: "landmark:ludus",
    name: "The Gladiator School",
    model: "court",
    x: 15,
    z: 7,
  },
];
/** The plinths' top, above the floor. */
export const PLINTH = 1.1;

/** A point of the plan in the city: x, z (and the floor's height). */
export function toWorld(lx: number, lz: number) {
  const c = Math.cos(MUSEUM.rot);
  const s = Math.sin(MUSEUM.rot);
  return {
    x: MUSEUM.x + lx * c - lz * s,
    z: MUSEUM.z + lx * s + lz * c,
  };
}

/** A point of the city in the plan's frame. */
export function toLocal(x: number, z: number) {
  const c = Math.cos(MUSEUM.rot);
  const s = Math.sin(MUSEUM.rot);
  const dx = x - MUSEUM.x;
  const dz = z - MUSEUM.z;
  return { x: dx * c + dz * s, z: -dx * s + dz * c };
}

/** A direction of the plan (along +z when 0) as a yaw in the city. */
export function toYaw(lx: number, lz: number) {
  const c = Math.cos(MUSEUM.rot);
  const s = Math.sin(MUSEUM.rot);
  return Math.atan2(lx * c - lz * s, lx * s + lz * c);
}

/** The height of the levelled ground under the museum. */
export const museumGround = () => groundAt(MUSEUM.x, MUSEUM.z);

/**
 * Standing at (x, z) inside the hall, in the baths, at home or in a house of
 * prayer, a height just above its floor, for
 * landing there rather than on the roof; undefined anywhere else.
 */
export function floorHint(x: number, z: number) {
  const p = toLocal(x, z);
  return Math.abs(p.x) < HALL_X && Math.abs(p.z) < HALL_Z
    ? museumGround() + FLOOR + 1.5
    : (bathsFloor(x, z) ?? roomFloor(x, z));
}

/** Come to the museum: inside the door, facing the great screen. */
export function museumStart() {
  const at = toWorld(0, HALL_Z - 4);
  // Under the roof: land on the hall's floor, not on top.
  return {
    x: at.x,
    z: at.z,
    yaw: toYaw(0, -1),
    y: museumGround() + FLOOR + 1.5,
  };
}
