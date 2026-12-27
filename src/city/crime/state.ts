/**
 * The player's side of a crime: what their hand is doing, whether the watch
 * can see them, where they hide. Plain fields for the frame loop, and a small
 * store for what the screen shows. In a life the server keeps the heat and
 * the money; a visitor's heat is kept here, and there is no money in it.
 */
import { useSyncExternalStore } from "react";
import { bleed } from "../fx/blood";
import { getLife } from "../life/store";
import type { Goods } from "../trade/wares";
import { PLAYER } from "../walk/player";
import { EMPTY, type Kit } from "./kit";
import { fades, HEAT, hotter, slain, TAKE_BACK_S } from "./rules";

/** What there is to steal here, and how. */
export type Mark =
  | { kind: "stranger"; id: number; label: string }
  | { kind: "player" | "thief"; id: string; label: string };
/** Whom a blow would land on. */
export type Foe =
  | { kind: "stranger"; id: number; name: string }
  | { kind: "guard"; id: number; name: string }
  | { kind: "rider"; id: number; name: string }
  | { kind: "player"; id: string; name: string };

export const CRIME = {
  /** A visitor's own heat, 0..100. */
  heat: 0,
  /** Killings since the watch last had nothing against them. */
  kills: 0,
  /** When the last crime was, and when the watch last had sight of them, ms. */
  at: 0,
  seenAt: 0,
  seen: false,
  hiding: false,
  /** Knocked down until then, ms, to be carried off to the cells. */
  downed: 0,
  /** Beaten half dead: over it by then, ms, or dead; 0 when not. */
  beaten: 0,
  /** In the cells until then, ms. */
  cells: 0,
  /** Pressed: the G key, or the button. */
  press: false,
  /** At whom a blow would go; and when the last one was, ms (moves.ts has
   * the rest). */
  foe: null as Foe | null,
  struckAt: 0,
  /** Dead until then, ms: waking at home. */
  dead: 0,
  mark: null as Mark | null,
  /** The hand in a purse: whose, and how far along, seconds. */
  task: null as {
    mark: Mark;
    t: number;
    of: number;
    left: boolean;
    /** From someone lying there, who won't feel it. */
    cold: boolean;
  } | null,
};

export const heatNow = () => {
  const { living, life } = getLife();
  return living && life ? life.heat : CRIME.heat;
};

/** What the player has with them: a life's, or a visitor's own. */
export const kitNow = (): Kit => {
  const { living, life } = getLife();
  return living && life ? life.kit : shown.kit;
};

/** Not able to do a thing: dead, or knocked down. */
export const laidLow = () => Math.max(CRIME.dead, CRIME.downed) > Date.now();
/** Behind bars. */
export const jailed = () => CRIME.cells > Date.now();

export type Shown = {
  /** How much they are wanted, 0 to 5. */
  stars: number;
  seen: boolean;
  hiding: boolean;
  /** Lost among the crowd at a show. */
  crowd: boolean;
  /** Knocked down, and the watch about to carry them off. */
  downed: boolean;
  /** Seconds left to get over a beating; 0 when not beaten. */
  beaten: number;
  /** Seconds left in the cells. */
  cells: number;
  /** What the steal button would do. */
  mark: string | null;
  task: { label: string; seconds: number } | null;
  /** What could be taken and ridden here (ride/snatch.ts). */
  snatch: string | null;
  /** Someone's hand in this player's purse. */
  hand: string | null;
  note: string | null;
  /** Whom the strike button would hit. */
  foe: string | null;
  /** Someone is fighting them: the watch, or a passer-by who hits back. */
  hostile: boolean;
  /** The bag, or an armourer's counter, or a market stall, is open; and
   * which stall, by place. */
  panel: "bag" | "shop" | "stall" | null;
  stall: string | null;
  /** The one last struck, and what health they have left. */
  fight: { name: string; left: number } | null;
  /** This player's own, 0..100. */
  health: number;
  /** A visitor's own money: gone when the visit ends. */
  purse: number;
  kit: Kit;
  /** And their goods, and what they have sold of them (trade/wares.ts). */
  goods: Goods;
  sold: Goods;
  died: { by: string; denarii: number } | null;
};
const NONE: Shown = {
  stars: 0,
  seen: false,
  hiding: false,
  crowd: false,
  downed: false,
  beaten: 0,
  cells: 0,
  mark: null,
  task: null,
  snatch: null,
  hand: null,
  note: null,
  foe: null,
  hostile: false,
  panel: null,
  stall: null,
  fight: null,
  health: 100,
  purse: 0,
  kit: EMPTY,
  goods: {},
  sold: {},
  died: null,
};
let shown = NONE;
const listeners = new Set<() => void>();
export function show(patch: Partial<Shown>) {
  let changed = false;
  for (const k of Object.keys(patch) as (keyof Shown)[])
    if (shown[k] !== patch[k]) changed = true;
  if (!changed) return;
  // Hurt, by whomever: it is seen.
  const lost = shown.health - (patch.health ?? shown.health);
  if (lost > 1) {
    const a = Math.random() * Math.PI * 2;
    const much = Math.min(1.4, lost / 22);
    bleed(PLAYER.x, PLAYER.y + 1.2, PLAYER.z, Math.sin(a), Math.cos(a), much);
  }
  shown = { ...shown, ...patch };
  for (const l of listeners) l();
}
export const crimeNow = () => shown;
export function useCrime<T>(pick: (s: Shown) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pick(shown),
    () => pick(NONE),
  );
}

let noteTimer: ReturnType<typeof setTimeout> | undefined;
/** A word to the player; in a life the server's own messages say most of it. */
export function note(text: string, ms = 3200) {
  show({ note: text });
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => show({ note: null }), ms);
}

/** A visitor has killed. */
export const killing = () => Object.assign(CRIME, slain(CRIME));
/** A visitor has done wrong. */
export function wrong(by: number) {
  CRIME.heat = hotter(CRIME.heat, by);
}

let handTimer: ReturnType<typeof setTimeout> | undefined;
export function handIn(name: string, seconds: number) {
  show({ hand: name });
  clearTimeout(handTimer);
  handTimer = setTimeout(() => show({ hand: null }), seconds * 1000);
}

/** Who has this player's money, by the id others know them by. */
const thieves = new Map<string, { name: string; until: number }>();
export function thief(id: string, name: string, seconds: number) {
  if (seconds > 0)
    thieves.set(id, { name, until: Date.now() + seconds * 1000 });
  else thieves.delete(id);
}
export function isThief(id: string) {
  const t = thieves.get(id);
  return !!t && t.until > Date.now();
}
export const takeBackFor = TAKE_BACK_S;

/** Locked up for so long; 0 seconds: let out. */
export function toCells(seconds: number) {
  CRIME.cells = seconds > 0 ? Date.now() + seconds * 1000 : 0;
  CRIME.downed = 0;
  calmDown();
}
export function downed(seconds: number) {
  CRIME.downed = Date.now() + seconds * 1000;
  calmDown();
}
export function beaten(seconds: number) {
  CRIME.beaten = seconds > 0 ? Date.now() + seconds * 1000 : 0;
  calmDown();
}

export function openPanel(panel: Shown["panel"]) {
  show({ panel: laidLow() ? null : panel });
}

/** One thing still to come of a visitor's crimes; none outlasts the visit. */
let pending: ReturnType<typeof setTimeout> | undefined;
export function later(seconds: number, then: () => void) {
  clearTimeout(pending);
  pending = setTimeout(then, seconds * 1000);
}

function calmDown() {
  show({ panel: null });
  CRIME.seen = false;
  CRIME.hiding = false;
  CRIME.task = null;
}

/** Leaving the streets, or another life: all of it is forgotten. */
export function forgetCrime() {
  CRIME.heat = 0;
  CRIME.cells = 0;
  CRIME.dead = 0;
  CRIME.downed = 0;
  CRIME.beaten = 0;
  clearTimeout(pending);
  thieves.clear();
  calmDown();
  show(NONE);
}

/** A visitor's heat, a moment on: what the server does for a life. */
export function cool(dt: number) {
  if (CRIME.heat <= 0) {
    CRIME.kills = 0;
    return;
  }
  if (!CRIME.seen && Date.now() - CRIME.at > HEAT.calm * 1000) {
    CRIME.heat = Math.max(0, CRIME.heat - fades(CRIME.heat) * dt);
    if (CRIME.heat === 0) note("You lost the watch");
  }
}

let fightTimer: ReturnType<typeof setTimeout> | undefined;
export function hitThem(name: string, left: number) {
  show({ fight: { name, left } });
  clearTimeout(fightTimer);
  fightTimer = setTimeout(() => show({ fight: null }), 4000);
}

export const earn = (n: number) => show({ purse: shown.purse + n });

export const setHealth = (health: number) => show({ health });

/** Killed: nothing to be done until waking at home. */
export function died(by: string, denarii: number, seconds: number) {
  CRIME.dead = Date.now() + seconds * 1000;
  calmDown();
  show({ died: { by, denarii }, hand: null, fight: null });
  setTimeout(() => show({ died: null }), seconds * 1000 + 400);
}
