/**
 * How the player swims: a steady stroke that can be kept up all day, and a
 * fast one for as long as the breath lasts. Spend it all and the arms go
 * heavy for a while, so a race is won by easing off in time.
 */
const STEADY = 1.5;
const FAST = 2.4;
const SPENT = 1.1;
/** Seconds of fast swimming in a full breath, and to get it all back. */
const LASTS = 18;
const RETURNS = 24;
/** Out of breath, until there is this much of it again. */
const ENOUGH = 0.3;

export const STROKE = {
  /** 0 to 1. */
  breath: 1,
  spent: false,
};

/** The pace for the next `dt` seconds. */
export function stroke(moving: boolean, fast: boolean, dt: number) {
  const s = STROKE;
  const hard = moving && fast && !s.spent;
  s.breath = Math.min(
    1,
    Math.max(0, s.breath + (hard ? -dt / LASTS : dt / RETURNS)),
  );
  if (s.breath === 0) s.spent = true;
  else if (s.breath > ENOUGH) s.spent = false;
  if (!moving) return 0;
  return s.spent ? SPENT : hard ? FAST : STEADY;
}
