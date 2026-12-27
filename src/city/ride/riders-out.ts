/** The riders out near the player: how many, for the crowd makes room for
 * them; and where each is, for whoever would knock one off their horse. */
export type RiderOut = {
  /** Out in the streets at all. */
  on: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Seconds until they are back in the saddle; 0 when they are in it. */
  down: number;
  /** Which side of the horse they came off, 1 or -1. */
  off: 1 | -1;
  /** The player has their horse: they are on foot from now on. */
  taken: boolean;
};
export const RIDERS = { out: 0, all: [] as RiderOut[] };

/** On the ground for so long, then up and back into the saddle, seconds. */
export const THROWN_S = 5;
export const RISES_S = 1.8;

/** Off their horse, along (nx, nz). False if they are off it already. */
export function unseat(i: number, nx: number, nz: number) {
  const r = RIDERS.all[i];
  if (!r?.on || r.taken || r.down > 0) return false;
  r.down = THROWN_S;
  r.off = nx * Math.cos(r.yaw) - nz * Math.sin(r.yaw) >= 0 ? 1 : -1;
  return true;
}
