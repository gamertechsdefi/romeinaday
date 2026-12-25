/**
 * What the on-screen controls ask of the walker, beside the keyboard: plain
 * fields the walker reads each frame. The presses (jump, use, alt) stay set
 * until it has taken them.
 */
export const INPUT = {
  /** The pad: right and forward, -1 to 1. */
  x: 0,
  y: 0,
  run: false,
  jump: false,
  /** The same as pressing E, R and H. */
  use: false,
  alt: false,
  horse: false,
  /** In the balloon: up (1) or down (-1), while it is pressed. */
  lift: 0,
};

export function releasePad() {
  INPUT.x = 0;
  INPUT.y = 0;
  INPUT.lift = 0;
}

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
}
