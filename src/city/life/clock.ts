/**
 * The shared world's clock. Every life in the city lives by the same day and
 * hour, worked out from one starting moment (the epoch), so that game
 * servers and browsers agree on the time without asking each other.
 *
 * Daylight runs at a game hour a real minute, dawn (FIRST_HOUR) to dusk
 * (LAST_HOUR) in 12.6 minutes; the night passes in an instant, and the next
 * day begins. Day 0 is 21 April AD 320, as in the sky view.
 */
import { FIRST_HOUR, LAST_HOUR } from "../world/sun";

/** Real seconds in a game hour. */
export const SECONDS_PER_HOUR = 60;
/** Real seconds from one dawn to the next. */
export const SECONDS_PER_DAY = (LAST_HOUR - FIRST_HOUR) * SECONDS_PER_HOUR;

export type WorldTime = { day: number; hour: number };

/** The day and hour at `now` (ms) for a world begun at `epoch` (ms). */
export function worldTime(now: number, epoch: number): WorldTime {
  const seconds = Math.max(0, (now - epoch) / 1000);
  const day = Math.floor(seconds / SECONDS_PER_DAY);
  const into = seconds - day * SECONDS_PER_DAY;
  return { day, hour: FIRST_HOUR + into / SECONDS_PER_HOUR };
}

/** Real milliseconds until the next dawn. */
export function untilDawn(now: number, epoch: number) {
  const { hour } = worldTime(now, epoch);
  return (LAST_HOUR - hour) * SECONDS_PER_HOUR * 1000;
}
