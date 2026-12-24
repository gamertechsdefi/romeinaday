/** The player in the water, and the race they are in, for what draws them. */
import { useSyncExternalStore } from "react";
import { crimeNow, note, show } from "../crime/state";
import { prizeLeft } from "../life/model";
import { getLife, joinRace, onRaceOver } from "../life/store";
import { serverNow } from "../net/presence";
import { requestWarp } from "../walk/warp";
import { ACROSS, FLOATS_AT, toWorld } from "./place";
import { type Entry, enterHeat, follow, nextHeat, placeAfter } from "./race";
import { STROKE } from "./stroke";

export type Result = {
  seconds: number;
  /** Waiting for the server's word: null. */
  place: number | null;
  prize: number;
  best: boolean;
};
type Swim = {
  /** Out of their depth. */
  wet: boolean;
  race: Entry | null;
  /** How the last race went, until it is put away. */
  result: Result | null;
  /** The heat last swum, whose swimmers are still about. */
  heat: { heat: number; start: number } | null;
};
let state: Swim = { wet: false, race: null, result: null, heat: null };
const none = state;
const listeners = new Set<() => void>();
function set(patch: Partial<Swim>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
export const swimNow = () => state;
export function useSwim<T>(pick: (s: Swim) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => pick(state),
    () => pick(none),
  );
}

export function setWet(wet: boolean) {
  if (wet !== state.wet) set({ wet });
}

/** The quickest on this device. */
const KEY = "roma.swim";
function isBest(seconds: number) {
  try {
    const was = Number(localStorage.getItem(KEY));
    if (was > 0 && was <= seconds) return false;
    localStorage.setItem(KEY, String(seconds));
    return was > 0;
  } catch {
    return false;
  }
}

/** A visitor's prizes, kept as long as their purse is. */
let won = 0;
let asking = false;

function off(heat: number, start: number, lane: number) {
  STROKE.breath = 1;
  STROKE.spent = false;
  set({
    race: enterHeat(heat, start, lane),
    heat: { heat, start },
    result: null,
  });
}

/** Put one's name down: taken to the rope, for the next heat. */
export async function enterRace() {
  if (asking || state.race) return;
  if (getLife().living) {
    asking = true;
    const at = await joinRace();
    asking = false;
    if (at) off(at.heat, at.start, at.lane);
    return;
  }
  if (crimeNow().stars > 0) return note("Lose the watch first");
  const { heat, start } = nextHeat(serverNow());
  const lane = 1.5;
  requestWarp({ ...toWorld(0, lane), yaw: ACROSS, y: FLOATS_AT });
  off(heat, start, lane);
}

export function leaveRace() {
  set({ race: null, heat: null });
}

/** Each frame of a race: where they are. */
export function raceStep(x: number, z: number) {
  const e = state.race;
  if (!e) return;
  const now = serverNow();
  const over = follow(e, x, z, now);
  if (over === null) return;
  if (over === "out") {
    note("You are out of the race");
    return leaveRace();
  }
  const best = isBest(over);
  if (getLife().living) {
    // The server has timed it too, and has the last word.
    set({ race: null, result: { seconds: over, place: null, prize: 0, best } });
    return;
  }
  const place = placeAfter(e.heat, over);
  const prize = prizeLeft(place, won);
  won += prize;
  if (prize > 0) show({ purse: crimeNow().purse + prize });
  set({ race: null, result: { seconds: over, place, prize, best } });
}

onRaceOver((seconds, place, prize) => {
  // By the server's watch.
  const best = state.result?.best ?? false;
  set({ race: null, result: { seconds, place, prize, best } });
});

export function putAway() {
  if (state.result) set({ result: null });
}
