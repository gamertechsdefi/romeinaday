/** Rings spreading on the river, asked for by whoever is swimming. */
export type Ring = { x: number; z: number; size: number; t: number };
/** Seconds a ring lasts. */
export const LASTS = 1.7;
export const RINGS: Ring[] = Array.from({ length: 90 }, () => ({
  x: 0,
  z: 0,
  size: 0,
  t: LASTS,
}));
let next = 0;

export function ripple(x: number, z: number, size = 1) {
  Object.assign(RINGS[next], { x, z, size, t: 0 });
  next = (next + 1) % RINGS.length;
}

/** Someone going in from a height. */
export function splash(x: number, z: number) {
  ripple(x, z, 2.6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ripple(x + Math.cos(a) * 0.5, z + Math.sin(a) * 0.5, 0.7 + (i % 3) * 0.3);
  }
}
