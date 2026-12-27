/**
 * An ox cart in the player's hands. The city's carts are drawn and led by
 * walk/Townspeople.tsx; the one named here leaves its line, stands where the
 * player has it, and goes as they drive it (Walker.tsx). No three.js.
 */
import { HORSE } from "./horse";

export const CART = {
  /** Which of the city's carts, by its number among them; -1 for none. */
  i: -1,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  speed: 0,
  /** How high its front board is now, where the driver sits. */
  seat: 0,
};
/** The carts within a few steps, said each frame by those who draw them. */
export const BY_CARTS: {
  i: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}[] = [];

/** From its middle to the oxen's noses, to its tail; and half its width. */
export const LONG = { fore: 3.75, aft: 1, r: 0.85 };
/** The driver sits so far ahead of its middle. */
export const BOARD = 0.95;

/** Metres per second: led along, at a trot, and whipped on. Oxen are oxen. */
const WALK = 1.3;
const TROT = 2.6;
export const HASTE = 5;
const BACK = -0.9;
const GATHERS = 1.3;
const PULLS = 4.5;

/** How far off its side someone at (x, z) is, metres. */
export function offCart(
  c: { x: number; z: number; yaw: number },
  x: number,
  z: number,
) {
  const s = Math.sin(c.yaw);
  const k = Math.cos(c.yaw);
  const along = Math.max(
    -LONG.aft,
    Math.min(LONG.fore, (x - c.x) * s + (z - c.z) * k),
  );
  return Math.hypot(c.x + s * along - x, c.z + k * along - z) - LONG.r;
}

const turn = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));

/**
 * One frame of driving, like `rein` for a horse: slow to turn, slow to stop,
 * and it backs out of where it can't go on. `room` is what is clear before
 * the noses and behind the tail; `fits` whether it can stand at a heading.
 */
export function reinCart(
  want: { yaw: number; push: number; run: boolean } | null,
  room: { fore: number; aft: number },
  fits: (yaw: number) => boolean,
  dt: number,
) {
  let target = 0;
  if (want) {
    const off = turn(HORSE.yaw, want.yaw);
    const most = Math.min(0.95, 0.45 + 0.16 * Math.abs(HORSE.speed)) * dt;
    const yaw = HORSE.yaw + Math.max(-most, Math.min(most, off));
    const turns = fits(yaw);
    if (turns) HORSE.yaw = yaw;
    const pace = want.run ? HASTE : want.push < 0.6 ? WALK : TROT;
    target = pace * Math.max(0.15, Math.cos(off));
    // Its nose to a wall, and wanted elsewhere: back a little first.
    if ((room.fore < 0.4 || !turns) && Math.abs(off) > 0.5) target = BACK;
  }
  if (target >= 0)
    target = Math.min(
      target,
      Math.sqrt(2 * PULLS * 0.8 * Math.max(0, room.fore - 0.25)),
    );
  else if (room.aft < 0.3) target = 0;
  const by = (Math.abs(target) > Math.abs(HORSE.speed) ? GATHERS : PULLS) * dt;
  HORSE.speed += Math.max(-by, Math.min(by, target - HORSE.speed));
}
/** How far ahead of the noses to look. */
export const cartLook = () => 1 + HORSE.speed ** 2 / (2 * PULLS * 0.8);
