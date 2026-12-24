/**
 * Where the swimming race is: across the Tiber and back from the Campus
 * Martius, just below Pons Agrippae, where the young men of Rome washed off
 * the dust of their exercise. No three.js scene here: the server reads it too.
 *
 * The course has its own frame: `u` runs from the starting rope towards the
 * far bank, `v` along the river, downstream.
 */
import { tiberCurve } from "../world/heightfield";

/** From the starting rope to the turning rope, metres. */
export const LENGTH = 80;
/** Half as long as the ropes: turn and finish between their ends. */
export const HALF = 13;
/** The first rope is this far from the middle of the river. */
const FROM_MIDDLE = 40;

/** Along the whole modelled river, 0 to 1. */
const AT = tiberCurve.getPointAt(0.5);
const DOWN = tiberCurve.getTangentAt(0.5).setY(0).normalize();
/** Towards the Campus, which here is the north bank. */
const BANK = DOWN.x > 0 ? { x: DOWN.z, z: -DOWN.x } : { x: -DOWN.z, z: DOWN.x };

export function toWorld(u: number, v: number) {
  const d = FROM_MIDDLE - u;
  return {
    x: AT.x + BANK.x * d + DOWN.x * v,
    z: AT.z + BANK.z * d + DOWN.z * v,
  };
}

export function toCourse(x: number, z: number) {
  const dx = x - AT.x;
  const dz = z - AT.z;
  return {
    u: FROM_MIDDLE - (dx * BANK.x + dz * BANK.z),
    v: dx * DOWN.x + dz * DOWN.z,
  };
}

/** Which way to face to look across the river, and back at the Campus. */
export const ACROSS = Math.atan2(-BANK.x, -BANK.z);
export const HOME = ACROSS + Math.PI;

/** The timber jetty beside the ropes: from the bank out to the start. */
export const JETTY = { u0: -23.5, u1: -3, v: 16.5, w: 3.4, top: 0.95 };
/** Stone steps up the bank, for those who came to watch. */
export const STEPS = { u: -29, v0: -11, v1: 10, rows: 4, deep: 1.1, high: 0.5 };
/** Where the starter stands, on the jetty; and where a journey here ends. */
export const STARTER = { u: -4.6, v: 16.2 };
export const ARRIVE = { u: -36, v: 14 };
/** The jetty's foot, for the maps. */
export const START = toWorld(JETTY.u0, JETTY.v);

/** Near enough to put one's name down: on the bank or the jetty, or at the
 * rope. */
export function atStart(x: number, z: number) {
  const { u, v } = toCourse(x, z);
  return u > -42 && u < 4 && v > -15 && v < 26;
}

export const awayFrom = (x: number, z: number) => {
  const { u, v } = toCourse(x, z);
  return Math.hypot(u, v);
};

/** Feet lower than this and the river is carrying them (nowhere else is so low). */
export const AFLOAT = -0.9;
/** Where a swimmer's feet hang below the surface. */
export const FLOATS_AT = -1.3;
export const swims = (y: number) => y < AFLOAT;
