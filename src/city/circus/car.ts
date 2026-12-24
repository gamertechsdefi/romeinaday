/** The player's chariot while they drive it, and which race is on the track. */
import { showTime } from "../arena/state";
import { serverNow } from "../net/presence";
import { atGates, type Drive, type Entry } from "./drive";
import { type Race, raceAgainst, raceNow } from "./race";

export const CAR = {
  entry: null as Entry | null,
  d: atGates() as Drive,
  /** The watch at the finish line; 0 until then. */
  home: 0,
};

/** Seconds on the watch of the player's own race. */
export const carTime = (e: Entry) => (serverNow() - e.start) / 1000;

/** The race on the track now: the player's own, or the show's. */
export function raceOn(): { race: Race; t: number; mine: number | null } {
  const e = CAR.entry;
  if (e)
    return { race: raceAgainst(e.id, e.mine), t: carTime(e), mine: e.mine };
  return { ...raceNow(showTime()), mine: null };
}
