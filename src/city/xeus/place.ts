/** Where the emperor's box is in each venue, in the venue's own frame. No
 * three.js: the stands leave his place empty by it. */
import { FINISH_X } from "../circus/place";
import { TRACK } from "../landmarks/circusPlan";
import { ARENA_B } from "../landmarks/colosseumPlan";

export type BoxAt = {
  x: number;
  y: number;
  z: number;
  /** Which way it faces along local z. */
  face: 1 | -1;
  /** How far down its front reaches. */
  foot: number;
  /** The throne turned from the front of the box, to be seen by the seats. */
  turn: number;
};

/** At the head of the short axis, on the podium over the north gate. */
export const ARENA_BOX: BoxAt = {
  x: 0,
  y: 6.5,
  z: -ARENA_B + 0.1,
  face: 1,
  foot: 2.35,
  turn: 0,
};
/** Beside the finish. */
export const CIRCUS_BOX: BoxAt = {
  x: FINISH_X,
  y: 6.7,
  z: TRACK.width / 2 + 0.1,
  face: -1,
  foot: 3.2,
  turn: 0.8,
};

/** Nobody sits here: his box is on it, or right before their eyes. */
export function taken(box: BoxAt, x: number, z: number) {
  const back = (box.z - z) * box.face;
  return Math.abs(x - box.x) < 6 && back > -2 && back < 11.5;
}
