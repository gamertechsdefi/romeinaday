/**
 * What the player is heading for, shown by the pointer and the maps: a
 * monument they marked, else what their life needs next, else the nearest
 * sight of Rome they have not yet found (the old guided tour, as a quest).
 */
import { LANDMARK_BY_ID, LANDMARKS } from "../data/landmarks";
import { objective } from "../life/objective";
import { getLife } from "../life/store";
import { getCity } from "../state/store";
import { byTouch } from "../walk/input";
import { PLAYER } from "../walk/player";
import { landmarkSpot } from "./mapData";

export type Goal = {
  text: string;
  place: { x: number; z: number } | null;
  /** Where the goal came from, for its marker. */
  kind: "waypoint" | "life" | "sight";
};

/** The nearest monument not yet found. */
export function nextSight(discovered: readonly string[], x: number, z: number) {
  let best: (typeof LANDMARKS)[number] | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const l of LANDMARKS) {
    if (discovered.includes(l.id)) continue;
    const at = landmarkSpot(l.id);
    if (!at) continue;
    const d = Math.hypot(at.x - x, at.z - z);
    if (d < bestD) {
      bestD = d;
      best = l;
    }
  }
  return best;
}

export function currentGoal(): Goal | null {
  const c = getCity();
  if (c.waypoint) {
    const l = LANDMARK_BY_ID.get(c.waypoint);
    const at = landmarkSpot(c.waypoint);
    if (l && at)
      return { text: `Head for ${l.english}`, place: at, kind: "waypoint" };
  }
  const { life, living } = getLife();
  if (life && living) {
    const o = objective(life, c.hour, PLAYER.x, PLAYER.z);
    const text = byTouch() ? o.text.replace(" (T to travel)", "") : o.text;
    return { text, place: o.place, kind: "life" };
  }
  const sight = nextSight(c.discovered, PLAYER.x, PLAYER.z);
  if (sight) {
    const at = landmarkSpot(sight.id);
    if (at)
      return {
        text: `Find ${sight.english} (${c.discovered.length}/${LANDMARKS.length} sights)`,
        place: at,
        kind: "sight",
      };
  }
  return null;
}
