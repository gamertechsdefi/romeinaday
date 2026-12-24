/**
 * Fishing from the quay and the landings: cast, wait for the float to go
 * under, and pull in time. Pure functions; for a life the server says when a
 * fish bites and what it was.
 */
export const FISH = [
  { name: "bleak", price: 1, share: 0.4 },
  { name: "mullet", price: 2, share: 0.33 },
  { name: "bass", price: 4, share: 0.2 },
  // From between the two bridges: the best there is, says Horace's Catius.
  { name: "great pike", price: 9, share: 0.07 },
] as const;
/** How many of each. */
export type Catch = [number, number, number, number];
export const NO_FISH: Catch = [0, 0, 0, 0];
/** As many as a string will hold. */
export const FULL = 12;

/** Seconds from the cast to the bite. */
export const biteIn = (roll: number) => 5 + roll * 13;
/** How long the fish stays on, seconds. */
export const HOLDS_S = 1.5;
/** A little late is only the network. */
export const LATE_S = 0.6;

export function whichFish(roll: number) {
  let r = roll;
  for (let i = 0; i < FISH.length; i++) {
    r -= FISH[i].share;
    if (r < 0) return i;
  }
  return 0;
}

export const howMany = (c: Catch) => c.reduce((a, b) => a + b, 0);
export const worth = (c: Catch) =>
  c.reduce((a, n, i) => a + n * FISH[i].price, 0);
export function withFish(c: Catch, i: number): Catch {
  const next: Catch = [...c];
  next[i]++;
  return next;
}
/** A catch as saved, checked. */
export function readCatch(raw: unknown): Catch {
  if (!Array.isArray(raw) || raw.length !== 4) return NO_FISH;
  return raw.map((n) =>
    Number.isInteger(n) && n > 0 ? Math.min(FULL, n) : 0,
  ) as Catch;
}
