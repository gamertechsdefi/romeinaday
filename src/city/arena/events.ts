/** What is on at each venue at this moment, for the card and the voice. */

import { raceOn } from "../circus/car";
import { raceLines } from "../circus/commentary";
import { raceCaption, raceNow, raceRoar } from "../circus/race";
import type { WorldTime } from "../life/clock";
import { playNow } from "../play/state";
import { type Line, linesOf } from "./commentary";
import { DUEL, duelTime } from "./duel";
import { captionAt, nowOn, roarAt } from "./show";
import type { VenueId } from "./venues";

export type Event = {
  /** The same object for as long as the same fight or race is on. */
  of: object;
  /** Seconds into it. */
  t: number;
  caption: () => [string, string];
  lines: () => Line[];
  roar: () => number;
};

export function eventAt(venue: VenueId, now: WorldTime): Event {
  // The player's own race or bout: ui/PlayHud.tsx tells it.
  const { mode, drove, fought } = playNow();
  if (venue === "circus" && mode === "drive") {
    const { race, t } = raceOn();
    const won = drove?.place === 1 ? 1 : 0;
    return {
      of: race,
      t,
      caption: () => ["", ""],
      lines: () => [],
      roar: () => Math.max(won, raceRoar(race, t)),
    };
  }
  if (venue === "colosseum" && DUEL.ring === "arena" && DUEL.score) {
    const last = DUEL.score.struck.at(-1);
    const since = last ? duelTime() - last.t : 9;
    const loud = last?.result === "hit" ? 0.95 : 0.5;
    return {
      of: DUEL,
      t: duelTime(),
      caption: () => ["", ""],
      lines: () => [],
      roar: () => (fought?.won ? 1 : Math.max(0.25, loud * Math.exp(-since))),
    };
  }
  if (venue === "circus") {
    const { race, t } = raceNow(now);
    return {
      of: race,
      t,
      caption: () => raceCaption(race, t),
      lines: () => raceLines(race),
      roar: () => raceRoar(race, t),
    };
  }
  const { bout, t } = nowOn(now);
  return {
    of: bout,
    t,
    caption: () => captionAt(bout, t),
    lines: () => linesOf(bout),
    roar: () => roarAt(bout, t),
  };
}
