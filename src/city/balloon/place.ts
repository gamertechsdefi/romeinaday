/**
 * The balloon's landing ground beside the museum, and the limits of its
 * flight. No three.js: the server reads it too. Hot air is fourteen
 * centuries early here; Xeus likes the view.
 */
import { FOOTPRINTS, type Footprint } from "../data/footprints";
import { groundAt } from "../world/heightfield";

export const PAD = FOOTPRINTS.find((f) => f.id === "balloon") as Footprint;
/** The platform it is tied down on: its radius, and its top. */
export const PAD_R = 4.6;
export const PAD_TOP = 0.35;
/** Close enough to climb in, metres. */
export const BOARDS = 6;
/** The fastest the wind takes it, metres a second. */
export const AIR_SPEED = 30;

export const padHeight = () => groundAt(PAD.x, PAD.z) + PAD_TOP;
export const byPad = (x: number, z: number, slack = 0) =>
  Math.hypot(x - PAD.x, z - PAD.z) < BOARDS + slack;

/** Beside the platform, facing it, on the museum's side. */
export function padSide() {
  const away = PAD.rot;
  return {
    x: PAD.x + Math.cos(away) * -0.5 - Math.sin(away) * (PAD_R + 1),
    z: PAD.z + Math.sin(away) * -0.5 + Math.cos(away) * (PAD_R + 1),
    yaw: Math.atan2(Math.sin(away), -Math.cos(away)),
  };
}
