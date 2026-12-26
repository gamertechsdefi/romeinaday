import { useSyncExternalStore } from "react";

/**
 * What the on-screen controls ask of the walker, beside the keyboard: plain
 * fields the walker reads each frame. The presses (jump, use, alt) stay set
 * until it has taken them.
 */
export const INPUT = {
  /** The pad: right and forward, -1 to 1. */
  x: 0,
  y: 0,
  /** Held down for now: the whip. */
  run: false,
  /** The RUN button, on foot or on a horse: on until it is turned off. And in
   * the water or a boat, where going fast tires: off until it is wanted. */
  hurry: true,
  dash: false,
  jump: false,
  /** The same as pressing E, R and H. */
  use: false,
  alt: false,
  horse: false,
  /** Out of the show, as L does. */
  leave: false,
  /** Kept down: a blow being made ready, and a guard. */
  hit: false,
  guard: false,
  /** In the balloon: up (1) or down (-1), while it is pressed. */
  lift: 0,
};

/** The pad pushed this far, of its radius, is a run; short of it, a walk. */
const FULL = 0.75;
/** Whether the thumbs ask for haste. */
export function hasty(water = false) {
  const on = water ? INPUT.dash : INPUT.hurry;
  return INPUT.run || (on && Math.hypot(INPUT.x, INPUT.y) > FULL);
}

export function releasePad() {
  INPUT.x = 0;
  INPUT.y = 0;
  INPUT.lift = 0;
  INPUT.hit = false;
  INPUT.guard = false;
}

let touch = false;
const listeners = new Set<() => void>();

/**
 * Played by touch, or by keyboard: marks the page, which shows the controls
 * and lays the panels out to suit (the `touch:` variant in globals.css).
 */
export function setTouch(on: boolean) {
  document.documentElement.toggleAttribute("data-touch", on);
  if (!on) {
    releasePad();
    INPUT.run = false;
  }
  if (on === touch) return;
  touch = on;
  for (const l of listeners) l();
}
export const byTouch = () => touch;
/** The same for what draws a different thing by touch, not only a smaller one. */
export function useTouch() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    byTouch,
    () => false,
  );
}

/** A tick in the hand, on the phones that have one (not iPhones). */
export function buzz(ms: number | number[] = 8) {
  if (touch) navigator.vibrate?.(ms);
}
