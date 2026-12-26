/**
 * The ways to fight, the same in the street, against the watch, between
 * players and on the sand: a quick blow, a heavy one, a kick, a guard and a
 * dodge. What each does and how long it takes. Plain numbers and fields, for
 * the browser and the game server alike.
 */

export type MoveId = "quick" | "heavy" | "kick";
export type Move = {
  /** So many times a plain blow's harm. */
  harm: number;
  /** The same, of a blow that lands on a raised guard. */
  guarded: number;
  /** Seconds until it lands, and until another can follow. */
  lands: number;
  gap: number;
  /** How far it drives them back, metres per second. */
  shove: number;
};
export const MOVES: Record<MoveId, Move> = {
  quick: { harm: 1, guarded: 0.2, lands: 0.12, gap: 0.62, shove: 1.8 },
  heavy: { harm: 1.8, guarded: 0.5, lands: 0.26, gap: 1.15, shove: 3 },
  /** Hurts little, but a guard is no help against it. */
  kick: { harm: 0.6, guarded: 0.6, lands: 0.2, gap: 0.95, shove: 5 },
};
/** Reeling, they are hurt so many times more. */
export const REELING = 1.25;
/** The most any blow can do, of a plain one. */
export const HARDEST = MOVES.heavy.harm * REELING;
export const isMove = (x: unknown): x is MoveId =>
  typeof x === "string" && Object.hasOwn(MOVES, x);

/** Pressed for longer than this, a quick blow becomes a heavy one. */
export const HOLD_S = 0.24;
/** A guard raised so shortly before the blow turns it, and leaves whoever
 * struck it open for so long. */
export const PARRY_S = 0.28;
export const REELS_S = 1.2;
/** Out of a blow's way for so long; and until the next dodge. */
export const DODGE_S = 0.38;
export const DODGE_GAP_S = 0.95;
/** How fast one springs aside, metres per second. */
export const SPRING = 6.4;
/** Kicked, a guard stays down so long. */
export const OPENED_S = 0.7;

/** How another stands: sent between players. */
export type Stance = "open" | "guard" | "dodge";

/**
 * What the player is doing with their hands and feet just now: written by the
 * walker from the keys and buttons, read by whatever they fight.
 */
export const HANDS = {
  /** The strike key or button is down; and has gone down since last looked. */
  down: false,
  fresh: false,
  /** For how long, seconds, or -1 when no blow is being made ready. */
  held: -1,
  /** To be done now: taken by the street, or by the ring. */
  move: null as MoveId | null,
  /** Pressed: taken by the next frame. */
  kick: false,
  dodge: false,
  /** Guard wanted; up; and since when, ms. */
  guard: false,
  up: false,
  upAt: 0,
  /** No guard until then, ms: it has been kicked down. */
  openTo: 0,
  /** The last dodge: when, ms, and which way in the world. */
  dodgedAt: 0,
  dx: 0,
  dz: 0,
  /** The last blow: when it began, ms; what it was; and its number in a run
   * of quick ones, which are not all alike. */
  at: 0,
  last: "quick" as MoveId,
  run: 0,
  /** Knocked back: taken by the walker, metres per second. */
  px: 0,
  pz: 0,
};

export function rest() {
  Object.assign(HANDS, {
    down: false,
    fresh: false,
    held: -1,
    move: null,
    kick: false,
    dodge: false,
    guard: false,
    up: false,
    px: 0,
    pz: 0,
  });
}

/**
 * One frame: from what is pressed to what is done. A tap is a quick blow; held
 * down, the arm goes back and a heavy one follows by itself.
 */
export function readHands(dt: number, able: boolean) {
  const h = HANDS;
  h.move = null;
  if (!able) return rest();
  if (h.kick) h.move = "kick";
  if (h.fresh) h.held = 0;
  else if (h.held >= 0 && h.down) h.held += dt;
  if (h.held >= 0 && !h.move) {
    if (h.held >= HOLD_S) h.move = "heavy";
    else if (!h.down) h.move = "quick";
  }
  if (h.move) h.held = -1;
  h.fresh = false;
  h.kick = false;
  const now = Date.now();
  // Not in the middle of a blow of one's own.
  const up = h.guard && h.held < 0 && now > h.openTo && now - h.at > 260;
  if (up && !h.up) h.upAt = now;
  h.up = up;
}

/** A blow is begun: which of a run of quick ones it is. */
export function begins(move: MoveId) {
  const now = Date.now();
  const h = HANDS;
  h.run = move === "quick" && now - h.at < 1300 ? h.run + 1 : 0;
  h.at = now;
  h.last = move;
  h.up = false;
}

/** Out of the way just now. */
export const dodging = () => Date.now() - HANDS.dodgedAt < DODGE_S * 1000;

/** What becomes of a blow aimed at the player, from (fx, fz). */
export function meets(
  move: MoveId,
  from: { x: number; z: number },
  me: { x: number; z: number; yaw: number },
): "hit" | "guarded" | "parried" | "dodged" {
  const h = HANDS;
  if (dodging()) return "dodged";
  const dx = from.x - me.x;
  const dz = from.z - me.z;
  const d = Math.hypot(dx, dz) || 1;
  const push = (v: number) => {
    h.px -= (dx / d) * v;
    h.pz -= (dz / d) * v;
  };
  // No guard behind one's back.
  const before = (dx * Math.sin(me.yaw) + dz * Math.cos(me.yaw)) / d > -0.1;
  const now = Date.now();
  if (h.up && before && move !== "kick") {
    if (now - h.upAt < PARRY_S * 1000) return "parried";
    push(1.6);
    return "guarded";
  }
  if (move === "kick") {
    h.openTo = now + OPENED_S * 1000;
    h.up = false;
  }
  push(MOVES[move].shove);
  return "hit";
}
