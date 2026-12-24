/**
 * The watch's station: where it stands, and its cells. Pure sums on the
 * place in life/places.ts, for the browser that builds it and the game
 * server that locks people up in it.
 */
import { placeById } from "../life/places";
import { groundAt } from "../world/heightfield";

/** In the station's own frame: z runs back from whoever stands before it. */
export const CELLS = [-2.95, 0, 2.95];
export const CELL_W = 2.8;
/** The bars, and the back wall. */
export const BARS_Z = -7.3;
export const BACK_Z = -10.4;
export const HALF_W = 4.6;
/** The front edge of the floor and roof. */
export const FRONT_Z = -4.4;

type Spot = { x: number; y: number; z: number; yaw: number };
let made: { x: number; y: number; z: number; yaw: number } | null = null;

/** The station's place, the height of its floor and its turn. */
export function station() {
  if (made) return made;
  const p = placeById("watch");
  if (!p) return null;
  const yaw = p.yaw + Math.PI;
  let y = Number.NEGATIVE_INFINITY;
  for (const x of [-HALF_W, 0, HALF_W])
    for (const z of [FRONT_Z, (FRONT_Z + BACK_Z) / 2, BACK_Z]) {
      const [wx, wz] = turned(p.x, p.z, yaw, x, z);
      y = Math.max(y, groundAt(wx, wz));
    }
  made = { x: p.x, y: y + 0.15, z: p.z, yaw };
  return made;
}

function turned(ox: number, oz: number, yaw: number, x: number, z: number) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [ox + x * c + z * s, oz - x * s + z * c] as const;
}

/** A point of the station's own frame, in the city. */
export function inStation(x: number, z: number): Spot | null {
  const st = station();
  if (!st) return null;
  const [wx, wz] = turned(st.x, st.z, st.yaw, x, z);
  return { x: wx, y: st.y, z: wz, yaw: st.yaw };
}

/** Standing in cell `k`, looking out; `y` a little above the floor. */
export function cellSpot(k: number): Spot | null {
  const at = inStation(CELLS[k % CELLS.length], (BARS_Z + BACK_Z) / 2);
  return at && { ...at, y: at.y + 0.6 };
}

/** Let out: in the street before the station. */
export function freeSpot() {
  const p = placeById("watch");
  return p && { x: p.x, z: p.z, yaw: p.yaw + Math.PI };
}
/** How far from the middle of a cell its corners are, metres. */
export const CELL_REACH = 2.4;
