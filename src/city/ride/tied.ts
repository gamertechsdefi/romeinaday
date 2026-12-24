/** The hitching rails about the city, and which of their horses are gone. */
import { lifePlaces, type Place } from "../life/places";

/** A stolen horse's place at the rail stays empty this long. */
const EMPTY_MS = 5 * 60_000;

let made: Place[] | null = null;
export function rails() {
  if (!made?.length) made = lifePlaces().filter((p) => p.kind === "rail");
  return made;
}

/** When each horse taken from a rail was taken, ms. */
const taken = new Map<string, number[]>();
export function takeFrom(id: string) {
  taken.set(id, [...(taken.get(id) ?? []), Date.now()]);
}

/** How many horses are tied there now: one or two, less those taken. */
export function tiedAt(id: string) {
  const n = 1 + (Number(id.slice(id.indexOf(":") + 1)) % 2);
  const gone = taken.get(id);
  if (!gone) return n;
  const now = Date.now();
  return Math.max(0, n - gone.filter((t) => now - t < EMPTY_MS).length);
}
