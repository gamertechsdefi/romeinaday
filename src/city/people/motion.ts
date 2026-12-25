/**
 * Where an agent is at a given moment, on the CPU. The vertex shader in
 * People.tsx does the same sums for every agent each frame; these copies are
 * for the few that matter on the CPU: the one under a click, and the one the
 * camera follows. Keep the two in step.
 */
import { Vector3 } from "three";
import { groundAt } from "../world/heightfield";
import type { Agent } from "./agents";

/** Shared animation clock, in seconds, written once a frame. */
export const PEOPLE_CLOCK = { value: 0 };

/** Uniforms the shader and these functions both read. */
export const PEOPLE_STATE = {
  hour: 12,
  /** Per group: the share of its agents that are out, 0..1. */
  shares: new Float32Array(10).fill(1),
  /** Device budget: agents with lod above it are never drawn. */
  density: 1,
  /**
   * People (not carts or litters) standing within `z` metres of (x, y) on the
   * ground plane are left out, because the walker's street shows them as
   * full figures instead (walk/Townspeople.tsx). `z` is 0 from the sky.
   */
  near: new Vector3(0, 0, 0),
  /** The same for carts and litters (walk/haulage.ts). */
  hauled: new Vector3(0, 0, 0),
};

/** Agents vanish beyond this distance from the camera, where they'd be specks. */
export const FAR = 2600;
/** Feet stand this far above the sampled ground. */
export const FOOT = 0.25;

export function agentPosition(a: Agent, time: number, out: Vector3) {
  const dx = a.bx - a.ax;
  const dz = a.bz - a.az;
  const len = Math.hypot(dx, dz);
  let x = a.ax;
  let z = a.az;
  if (len > 0.01 && a.speed > 0) {
    const t = ((((time * a.speed) / (2 * len) + a.phase) % 1) + 1) % 1;
    const s = t < 0.5 ? t * 2 : 2 - t * 2;
    x += dx * s;
    z += dz * s;
  }
  const y = Math.max(groundAt(x, z), a.yMin) + a.lift + FOOT;
  return out.set(x, y, z);
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Whether an agent is out at this hour, before any distance fade. */
export function agentOut(a: Agent) {
  const { hour, shares, density } = PEOPLE_STATE;
  if (a.lod > density) return false;
  if (a.rank >= shares[a.group]) return false;
  const vis =
    smoothstep(a.start - 0.25, a.start, hour) *
    (1 - smoothstep(a.end, a.end + 0.25, hour));
  return vis > 0.5;
}
