/**
 * Taking what somebody rides or drives: one press beside them pulls them
 * down and puts the player up in their place. Watch.tsx finds what is in
 * reach and does the pulling, Walker.tsx the getting up.
 */
import { GUARDS } from "../crime/chase";
import { PLAYER } from "../walk/player";
import { BY_CARTS, CART, offCart } from "./cart";
import { HORSE } from "./horse";
import { RIDERS } from "./riders-out";

export type Ride = {
  kind: "rider" | "guard" | "cart" | "mine";
  id: number;
  /** What the button and the key say. */
  label: string;
};
export const SNATCH = {
  can: null as Ride | null,
  /** Pressed: the J key, or the button. */
  press: false,
  /** They are coming down, and the player is not up yet. */
  busy: false,
  /** Up onto this, now. */
  mount: null as {
    x: number;
    y: number;
    z: number;
    yaw: number;
    coat: number;
    /** A cart, by its number. */
    cart: number | null;
  } | null,
};
export function forgetSnatch() {
  SNATCH.can = null;
  SNATCH.press = false;
  SNATCH.busy = false;
  SNATCH.mount = null;
  HORSE.cart = false;
  CART.i = -1;
}

/** A few quick steps: they are going by, faster than a thumb finds a button.
 * Whoever has been offered stays so for some metres more. */
const ARM = 3.8;
const STILL = 1.9;
/** Coming down off a horse takes so long, ms, before one can be on it. */
export const DRAGS_MS = 380;
/** The coats of the horses, as those who ride them have them. */
export const riderCoat = (i: number) => i * 2 + 4;
export const GUARD_COAT = 3;

/** The nearest thing to be taken and ridden, for someone on foot. */
export function findRide(): Ride | null {
  const was = SNATCH.can;
  let best: Ride | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  const offer = (d: number, kind: Ride["kind"], id: number, label: string) => {
    if (was?.kind === kind && was.id === id) d -= STILL;
    if (d >= ARM || d >= bestD) return;
    bestD = d;
    best = { kind, id, label };
  };
  const { x, y, z } = PLAYER;
  const from = (p: { x: number; y: number; z: number }) =>
    Math.abs(p.y - y) > 1.8 ? 99 : Math.hypot(p.x - x, p.z - z);
  RIDERS.all.forEach((r, i) => {
    if (r.on && !r.taken)
      offer(
        from(r),
        "rider",
        i,
        r.down > 0 ? "Take their horse" : "Pull them down and ride",
      );
  });
  GUARDS.forEach((g, i) => {
    if (g.on && g.mounted)
      offer(
        from(g),
        "guard",
        i,
        g.down > 0 ? "Take his horse" : "Pull the watchman down and ride",
      );
  });
  for (const c of BY_CARTS) {
    if (Math.abs(c.y - y) > 1.8) continue;
    // Its side is as good as its middle: an arm's length from that.
    const d = offCart(c, x, z) + 2.2;
    if (c.i === CART.i) offer(d, "mine", c.i, "Get up on the cart");
    else offer(d, "cart", c.i, "Take the cart");
  }
  return best;
}
