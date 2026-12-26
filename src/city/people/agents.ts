/**
 * The people of the city as data: where each one walks, when they are out,
 * what they look like. No three.js here, so the page's own UI can read it.
 *
 * Every agent walks back and forth along one straight segment (a standing
 * agent's segment has no length). The GPU moves them all; the CPU repeats the
 * same sums (motion.ts) only to pick or follow one.
 */
import type { RoleId } from "./identity";

export type Kind = "person" | "cart" | "litter";

/** Groups whose numbers the economy and the calendar turn up and down. */
export const GROUP = {
  street: 0,
  porters: 1,
  queue: 2,
  forum: 3,
  baths: 4,
  games: 5,
  quay: 6,
  road: 7,
  carts: 8,
  litters: 9,
} as const;
export const GROUP_COUNT = 10;

/** Skin tones, light to dark: an agent's `skin` indexes this. */
export const SKIN_TONES = [
  "#d8b08a",
  "#c9986f",
  "#b7835b",
  "#a06e4b",
  "#86593b",
  "#6a452e",
] as const;

export type Agent = {
  kind: Kind;
  role: RoleId;
  /** Seeds the name and story. */
  seed: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Metres per second; 0 stands still. */
  speed: number;
  /** 0..1, where along the walk the agent is at time 0. */
  phase: number;
  size: number;
  group: number;
  /** Out between these clock hours. */
  start: number;
  end: number;
  /** Out only while the group's share is above this, 0..1. */
  rank: number;
  /** Never lower than this (bridge decks, quays); -1000 for none. */
  yMin: number;
  /** Metres above the ground (seats in the Circus). */
  lift: number;
  tint: readonly [number, number, number];
  skin: number;
  /** Carrying a sack. */
  load: boolean;
  female: boolean;
  /** 0..1: thinned out first on slower devices. */
  lod: number;
  /** For spectators: the racing colour they cheer. */
  faction?: number;
};

let all: Agent[] = [];

/** Set once the scene has generated the crowd. */
export function setAgents(agents: Agent[]) {
  all = agents;
}

/** The whole crowd, in index order (empty until the scene has made it). */
export function allAgents(): readonly Agent[] {
  return all;
}

/** Told when someone's walk is not what it was (walk/mend.ts). */
let changed: ((index: number) => void) | null = null;
export function onWalkChanged(then: typeof changed) {
  changed = then;
}
export const walkChanged = (index: number) => changed?.(index);

export function agentAt(index: number): Agent | undefined {
  return all[index];
}
