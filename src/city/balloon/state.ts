/**
 * Getting into the balloon and out of it: in a life the server is asked
 * first; a visitor just climbs in.
 */
import { heatNow, note } from "../crime/state";
import { getLife, play } from "../life/store";
import { PLAYER } from "../walk/player";
import { requestWarp } from "../walk/warp";
import { BALLOON, SKY } from "./flight";
import { BOARDS, byPad, PAD, padHeight, padSide } from "./place";

/** One question at a time. */
let asking = false;
async function allowed(go: "up" | "out" | "back") {
  if (!getLife().living) return true;
  if (asking) return false;
  asking = true;
  try {
    return (await play({ do: "balloon", go })) !== null;
  } finally {
    asking = false;
  }
}

const leftNear = () =>
  BALLOON.has &&
  Math.hypot(
    BALLOON.x - PLAYER.x,
    (BALLOON.y - PLAYER.y) * 2,
    BALLOON.z - PLAYER.z,
  ) < BOARDS;
/** Near enough to climb into the one tied down, or their own. */
export const balloonNear = () =>
  !BALLOON.on &&
  (leftNear() ||
    (byPad(PLAYER.x, PLAYER.z) && Math.abs(PLAYER.y - padHeight()) < 4));

export async function climbIn() {
  if (BALLOON.on) return;
  if (heatNow() > 0) return note("Lose the watch first");
  const own = leftNear();
  if (!(await allowed("up"))) return;
  Object.assign(
    BALLOON,
    { on: true, has: true, vx: 0, vy: 0, vz: 0, height: 0 },
    own ? {} : { x: PAD.x, y: padHeight(), z: PAD.z, yaw: -PAD.rot + Math.PI },
  );
}

/** Out, on the ground: `then` puts them down beside it. */
export async function climbOut(then: () => void) {
  if (!BALLOON.on || !(await allowed("out"))) return;
  if (BALLOON.on) then();
  BALLOON.on = false;
}

/** Wherever it is, back to the museum. */
export async function flyBack() {
  if (!BALLOON.on || !(await allowed("back"))) return;
  // In a life the server has said where; the walker takes it from there.
  if (!getLife().living) requestWarp(padSide());
}

/** Gone from wherever it was. */
export function dropBalloon() {
  BALLOON.on = false;
  BALLOON.has = false;
  SKY.delete("own");
}

if (process.env.NODE_ENV !== "production" && typeof window !== "undefined")
  (window as unknown as { __balloon: unknown }).__balloon = {
    BALLOON,
    SKY,
    climbIn,
    flyBack,
  };
