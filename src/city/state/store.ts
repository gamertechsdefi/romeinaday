/**
 * The few things the page and the 3D scene share: what the pointer is over,
 * what is selected, and where the guided tour is. A tiny external store, so
 * it works on both sides of the canvas without context bridging.
 */
import { useSyncExternalStore } from "react";
import { LANDMARKS } from "../data/landmarks";
import { advance, type Economy, startingEconomy } from "../economy/simulate";
import { DEFAULT_HOUR, FIRST_HOUR, LAST_HOUR } from "../world/sun";

export type CityState = {
  hovered: string | null;
  /** Pointer position in CSS pixels, for the hover tooltip. */
  pointer: readonly [number, number];
  selected: string | null;
  /** Index into LANDMARKS while the guided tour runs. */
  tour: number | null;
  autoplay: boolean;
  /** Bumped to ask the camera to return to the overview. */
  overview: number;
  /** Time of day, in modern clock hours. */
  hour: number;
  /** Whether the day is running by itself. */
  dayRunning: boolean;
  /** The city's grain, markets and calendar, advanced a day at a time. */
  economy: Economy;
  economyOpen: boolean;
  /** The person picked out of the crowd, by agent index. */
  person: number | null;
  /** Whether the camera rides along with that person. */
  following: boolean;
  /** On foot in the streets, instead of looking down from the sky. */
  walking: boolean;
  /** Whether the streets' collision is laid out and the player stands in them. */
  walkReady: boolean;
  /** What can be done where the player stands, e.g. sit down. */
  walkHint: string | null;
  /** A second thing to do there, where a place offers two. */
  walkAlt: string | null;
  /** The landing page over the first view, until the visitor sets off. */
  landing: boolean;
  /** They have set off from it before, this visit. */
  begun: boolean;
  /** The full map of the city is open (M). */
  mapOpen: boolean;
  /** A monument the player has marked to head for, by landmark id. */
  waypoint: string | null;
  /** Monuments the player has reached on foot, kept between visits. */
  discovered: string[];
};

const initial: CityState = {
  hovered: null,
  pointer: [0, 0],
  selected: null,
  tour: null,
  autoplay: false,
  overview: 0,
  hour: DEFAULT_HOUR,
  dayRunning: false,
  economy: startingEconomy(),
  economyOpen: false,
  person: null,
  following: false,
  walking: false,
  walkReady: false,
  walkHint: null,
  walkAlt: null,
  landing: true,
  begun: false,
  mapOpen: false,
  waypoint: null,
  discovered: [],
};

const DISCOVERED_KEY = "roma.discovered";

let state = initial;
const listeners = new Set<() => void>();

export function getCity() {
  return state;
}

function set(patch: Partial<CityState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

export function subscribeCity(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Read a slice of the store; re-renders only when that slice changes. */
export function useCity<T>(select: (s: CityState) => T): T {
  return useSyncExternalStore(
    subscribeCity,
    () => select(state),
    () => select(initial),
  );
}

export const city = {
  hover(id: string | null, x = 0, y = 0) {
    if (
      id === state.hovered &&
      x === state.pointer[0] &&
      y === state.pointer[1]
    )
      return;
    set({ hovered: id, pointer: [x, y] });
  },
  /** The pointer left `id`; ignored if it has already moved onto another. */
  hoverOut(id: string) {
    if (state.hovered === id) set({ hovered: null });
  },
  select(id: string | null) {
    const i = LANDMARKS.findIndex((l) => l.id === id);
    // Picking something off the tour's route leaves the tour.
    set({
      selected: id,
      tour: state.tour !== null && i >= 0 ? i : null,
      // A monument takes the side panel, and the camera.
      economyOpen: id ? false : state.economyOpen,
      following: id ? false : state.following,
    });
  },
  selectPerson(index: number | null) {
    set({ person: index, following: index === null ? false : state.following });
  },
  follow(on: boolean) {
    set({
      // In the streets the camera stays with the player.
      following: on && state.person !== null && !state.walking,
      // Following leaves the monument behind.
      selected: on ? null : state.selected,
      tour: on ? null : state.tour,
      autoplay: on ? false : state.autoplay,
    });
  },
  /** Show or put away the landing page. */
  showLanding(on: boolean) {
    if (on !== state.landing) set({ landing: on, begun: state.begun || !on });
  },
  /** Come down into the streets, or go back up to the view from the sky. */
  walk(on: boolean) {
    if (on === state.walking) return;
    set({
      walking: on,
      // Going up to the sky is a choice made: the landing page has done its work.
      landing: on ? state.landing : false,
      begun: on && state.begun,
      // The street view has the camera to itself.
      following: false,
      selected: on ? null : state.selected,
      tour: on ? null : state.tour,
      autoplay: on ? false : state.autoplay,
    });
  },
  setWalkHint(hint: string | null, alt: string | null = null) {
    if (hint !== state.walkHint || alt !== state.walkAlt)
      set({ walkHint: hint, walkAlt: alt });
  },
  setWalkReady(ready: boolean) {
    if (ready !== state.walkReady) set({ walkReady: ready });
  },
  openEconomy(open: boolean) {
    set({
      economyOpen: open,
      selected: open ? null : state.selected,
      tour: open ? null : state.tour,
      autoplay: open ? false : state.autoplay,
    });
  },
  /** Go to a given day of the city's calendar (the economy is replayed to it). */
  setDay(day: number) {
    const now = state.economy.day;
    if (day === now) return;
    set({
      economy:
        day > now
          ? advance(state.economy, day - now)
          : advance(startingEconomy(), day),
    });
  },
  /** Night falls and the next day begins: the economy moves on. */
  passDays(days: number) {
    if (days > 0) set({ economy: advance(state.economy, days) });
  },
  close() {
    set({ selected: null, tour: null, autoplay: false });
  },
  startTour() {
    set({ tour: 0, selected: LANDMARKS[0].id, autoplay: false });
  },
  step(by: 1 | -1) {
    const from =
      state.tour ?? LANDMARKS.findIndex((l) => l.id === state.selected);
    const n = LANDMARKS.length;
    const i = from < 0 ? 0 : (from + by + n) % n;
    set({
      tour: state.tour === null ? null : i,
      selected: LANDMARKS[i].id,
      // Autoplay stops at the end of the loop.
      autoplay: state.autoplay && !(by === 1 && i === 0),
    });
  },
  setAutoplay(on: boolean) {
    set({ autoplay: on });
  },
  setHour(hour: number) {
    set({ hour: Math.min(LAST_HOUR, Math.max(FIRST_HOUR, hour)) });
  },
  runDay(on: boolean) {
    // Starting at dusk begins a new day.
    const restart = on && state.hour >= LAST_HOUR - 0.01;
    set({
      dayRunning: on,
      hour: restart ? FIRST_HOUR : state.hour,
      economy: restart ? advance(state.economy, 1) : state.economy,
    });
  },
  openMap(open: boolean) {
    if (open !== state.mapOpen) set({ mapOpen: open });
  },
  setWaypoint(id: string | null) {
    if (id !== state.waypoint) set({ waypoint: id });
  },
  /** The sights already found on earlier visits. */
  loadDiscovered() {
    try {
      const saved = JSON.parse(localStorage.getItem(DISCOVERED_KEY) ?? "[]");
      if (Array.isArray(saved))
        set({
          discovered: saved.filter((id) => LANDMARKS.some((l) => l.id === id)),
        });
    } catch {
      // A broken entry is forgotten.
    }
  },
  /** Reached a monument: true if it is new. */
  discover(id: string) {
    if (state.discovered.includes(id)) return false;
    const discovered = [...state.discovered, id];
    set({
      discovered,
      waypoint: state.waypoint === id ? null : state.waypoint,
    });
    try {
      localStorage.setItem(DISCOVERED_KEY, JSON.stringify(discovered));
    } catch {
      // Private mode: kept for this visit only.
    }
    return true;
  },
  overview() {
    set({
      following: false,
      selected: null,
      tour: null,
      autoplay: false,
      overview: state.overview + 1,
    });
  },
};
