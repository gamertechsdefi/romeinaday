/**
 * What the arena's parts share: whether the player is inside, how many are
 * (from the game server), the fight's whereabouts for the camera, and the
 * time the fights go by.
 */
import { useSyncExternalStore } from "react";
import { type WorldTime, worldTime } from "../life/clock";
import { worldNow } from "../life/store";
import { getWatching, onWatching } from "../net/presence";

/** Written each frame by the arena, read by the walker's camera. */
export const FIGHT = {
  /** There is a bout to look at closely. */
  on: false,
  x: 0,
  y: 0,
  z: 0,
  /** Metres further back to stand, for something long. */
  wide: 0,
  /** It ranges too far for one view: a seated player's gaze goes with it. */
  roams: false,
};

/**
 * The shared world's time; without the game server, one worked out the same
 * way from this device's own clock, so that there are fights all the same.
 */
export function showTime(): WorldTime {
  return worldNow() ?? worldTime(Date.now(), 0);
}

/** How many players are at the same show, or null when not told. */
export function useWatching() {
  return useSyncExternalStore(onWatching, getWatching, () => null);
}
