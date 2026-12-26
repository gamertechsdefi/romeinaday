/**
 * The two rings a player can fight in, in the world: the sand of the great
 * gladiators' school, for practice, and the Colosseum's. No three.js scene:
 * the game server asks where someone is with it.
 */
import { FOOTPRINTS } from "../data/footprints";
import { ARENA_A, ARENA_B, SAND } from "../landmarks/colosseumPlan";
import { LUDUS_A, LUDUS_B, SAND as LUDUS_SAND } from "../landmarks/ludusPlan";
import { groundAt } from "../world/heightfield";

export type RingId = "school" | "arena";

function ring(id: RingId, print: string, a: number, b: number, sand: number) {
  const f = FOOTPRINTS.find((p) => p.id === print) ?? { x: 0, z: 0, rot: 0 };
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  const base = groundAt(f.x, f.z);
  return {
    id,
    x: f.x,
    z: f.z,
    rot: f.rot,
    base,
    /** The sand's height. */
    y: base + sand,
    toWorld: (x: number, z: number) => ({
      x: f.x + x * c - z * s,
      z: f.z + x * s + z * c,
    }),
    toLocal(x: number, z: number) {
      const dx = x - f.x;
      const dz = z - f.z;
      return { x: dx * c + dz * s, z: -dx * s + dz * c };
    },
    /** On the sand, `in` metres or more from its wall. */
    on(x: number, z: number, inside = 0) {
      const p = this.toLocal(x, z);
      return (p.x / (a - inside)) ** 2 + (p.z / (b - inside)) ** 2 < 1;
    },
    /** The nearest spot on the sand, in its own frame. */
    hold(p: { x: number; z: number }, inside: number) {
      const k = Math.hypot(p.x / (a - inside), p.z / (b - inside));
      if (k <= 1) return;
      p.x /= k;
      p.z /= k;
    },
    /** Turns a way of facing in its own frame into the world's. */
    yaw: (y: number) => y - f.rot,
  };
}
export type Ring = ReturnType<typeof ring>;
export const RING: Record<RingId, Ring> = {
  school: ring("school", "ludus", LUDUS_A, LUDUS_B, LUDUS_SAND),
  arena: ring("arena", "colosseum", ARENA_A, ARENA_B, SAND),
};

/** Where a player begins, and which way they look: at the other man. */
export function corner(r: Ring) {
  return { ...r.toWorld(-4, 0), y: r.y + 1, yaw: r.yaw(Math.PI / 2) };
}
