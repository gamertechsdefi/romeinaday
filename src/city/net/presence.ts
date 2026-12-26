/**
 * The other players, as the server last described them: who the nearest are, and
 * a short history of where they were, for drawing them a little in the past
 * and moving them smoothly between snapshots. Plain objects read each frame;
 * React only hears when the set of players seen changes.
 */
import { useSyncExternalStore } from "react";
import type { WeaponId } from "../crime/kit";
import { HANDS, MOVES, type MoveId, type Stance } from "../crime/moves";
import { bleed } from "../fx/blood";
import { PLAYER } from "../walk/player";
import { type BlowEnd, FLAG, NEAR_RATE, type PublicPlayer } from "./protocol";
import { type FarPlayer, unpackFar, unpackNear } from "./wire";

export type Sample = {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  flags: number;
};

export type Remote = {
  id: string;
  who: PublicPlayer;
  samples: Sample[];
  /** The last thing they said, and when (local ms). */
  said: { text: string; at: number } | null;
  /** When they last struck someone, and last fell dead, local ms. */
  struck: number;
  fell: number;
  /** What was in their hand for it; null for a fist. */
  weapon: WeaponId | null;
  /** What blow it was, and the count of them; on guard now; and when they
   * last sprang aside, local ms. */
  move: MoveId;
  run: number;
  guard: boolean;
  dodged: number;
  /** How far to one side they are drawn, round a cart (walk/Others.tsx). */
  aside: { x: number; z: number };
};

/** Drawn this far behind the server's clock, to have two samples to blend. */
export const DELAY_MS = 300;

const remotes = new Map<string, Remote>();
/** Those met so far, by the number the packed messages use. */
const known = new Map<number, PublicPlayer>();
let far: FarPlayer[] = [];
let seenIds: string[] = [];
const listeners = new Set<() => void>();
/** Server time minus local time, ms. */
let offset = 0;

function changed() {
  for (const l of listeners) l();
}

export function setServerOffset(ms: number) {
  offset = ms;
}

export function serverNow() {
  return Date.now() + offset;
}

/** How many players are at the show this one is at; else null. */
let watching: number | null = null;
export const getWatching = () => watching;
export const onWatching = subscribe;
export function setWatching(n: number | null) {
  watching = n;
  changed();
}

export function resetPresence() {
  watching = null;
  remotes.clear();
  known.clear();
  far = [];
  seenIds = [];
  changed();
}

/** The ids of those near enough to be drawn. */
export const seenPlayers = () => seenIds;

/** Players newly near: their names and looks. A number may be used again. */
export function introduce(players: PublicPlayer[]) {
  for (const p of players) known.set(p.n, p);
}

/** Between two updates, ms; a longer gap means they stood still meanwhile. */
const STEP_MS = 1000 / NEAR_RATE;

export function nearPlayers(packed: string) {
  const { t, full, players } = unpackNear(packed);
  const ids = new Set<string>();
  for (const { n, ...at } of players) {
    const who = known.get(n);
    if (!who) continue;
    ids.add(who.id);
    let r = remotes.get(who.id);
    if (!r) {
      r = {
        id: who.id,
        who,
        samples: [],
        said: null,
        struck: 0,
        fell: 0,
        weapon: null,
        move: "quick",
        run: 0,
        guard: false,
        dodged: 0,
        aside: { x: 0, z: 0 },
      };
      remotes.set(who.id, r);
    }
    const last = r.samples.at(-1);
    // Still until just now: start from there, or they'd slide over slowly.
    if (last && t - last.t > STEP_MS * 2.5)
      r.samples.push({ ...last, t: t - STEP_MS });
    r.samples.push({ t, ...at });
    if (r.samples.length > 12) r.samples.splice(0, r.samples.length - 12);
  }
  // Only a full list says who is no longer near. They stay on the map, where
  // last seen, until its next update.
  if (full)
    for (const [id, r] of remotes) {
      if (ids.has(id)) continue;
      remotes.delete(id);
      const last = r.samples.at(-1);
      if (last && !far.some((p) => p.n === r.who.n))
        far = [...far, { n: r.who.n, x: last.x, z: last.z }];
    }
  const now = [...remotes.keys()];
  if (now.length !== seenIds.length || now.some((id, i) => id !== seenIds[i])) {
    seenIds = now;
    changed();
  }
}

export function farPlayers(packed: string) {
  far = unpackFar(packed);
}

/** The rest of the city's players, for the map: up to half a minute old. */
export function farDots() {
  return far.filter((p) => {
    const who = known.get(p.n);
    return !who || !remotes.has(who.id);
  });
}

export function said(from: string, text: string) {
  const r = remotes.get(from);
  if (r) r.said = { text, at: Date.now() };
}

/** One player near has struck another. */
export function blow(
  from: string,
  to: string,
  left: number,
  weapon: WeaponId | null,
  move: MoveId,
  how: BlowEnd,
) {
  const a = remotes.get(from);
  if (a) {
    a.struck = Date.now();
    a.weapon = weapon;
    a.move = move;
    a.run++;
  }
  const b = remotes.get(to);
  if (!b) {
    // This player: driven back by it.
    const s = a && how === "hit" ? placeOf(a, spot) : null;
    const dx = s ? PLAYER.x - s.x : 9;
    const dz = s ? PLAYER.z - s.z : 9;
    const d = Math.hypot(dx, dz) || 1;
    if (!to || d > 3.4) return;
    HANDS.px += (dx / d) * MOVES[move].shove;
    HANDS.pz += (dz / d) * MOVES[move].shove;
    return;
  }
  if (left <= 0) b.fell = Date.now();
  if (how !== "hit") return;
  const s = placeOf(b, spot);
  if (!s) return;
  // From whoever struck them, or simply before them.
  const by = a?.samples.at(-1) ?? PLAYER;
  const dx = s.x - by.x;
  const dz = s.z - by.z;
  const d = Math.hypot(dx, dz) || 1;
  const much = left <= 0 ? 1.4 : (weapon ? 0.9 : 0.4) * MOVES[move].harm;
  bleed(s.x, s.y + 1.25, s.z, dx / d, dz / d, much);
}
const spot: Sample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, speed: 0, flags: 0 };

/** Another player raises a guard, lets it down, or springs aside. */
export function stance(id: string, how: Stance) {
  const r = remotes.get(id);
  if (!r) return;
  r.guard = how === "guard";
  if (how === "dodge") r.dodged = Date.now();
}

export function remote(id: string) {
  return remotes.get(id);
}

const turn = (a: number, b: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Where a remote player is to be drawn now: blended between two samples. */
export function placeOf(r: Remote, out: Sample): Sample | null {
  const s = r.samples;
  if (s.length === 0) return null;
  const t = serverNow() - DELAY_MS;
  let i = s.length - 1;
  while (i > 0 && s[i - 1].t > t) i--;
  const b = s[i];
  const a = i > 0 ? s[i - 1] : b;
  const k = b.t === a.t ? 1 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  out.t = t;
  out.x = a.x + (b.x - a.x) * k;
  out.y = a.y + (b.y - a.y) * k;
  out.z = a.z + (b.z - a.z) * k;
  out.yaw = a.yaw + (turn(a.yaw, b.yaw) - a.yaw) * k;
  out.speed = a.speed + (b.speed - a.speed) * k;
  out.flags = b.flags;
  // A jump of more than a few metres is a journey: no sliding across town.
  if (Math.hypot(b.x - a.x, b.z - a.z) > 15) {
    out.x = b.x;
    out.y = b.y;
    out.z = b.z;
  }
  out.x += r.aside.x;
  out.z += r.aside.z;
  return out;
}

export function isAsleep(s: Sample) {
  return (s.flags & FLAG.asleep) !== 0;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const NONE: string[] = [];

/** The ids of the players in sight, re-rendering only when that set changes. */
export function useSeen() {
  return useSyncExternalStore(
    subscribe,
    () => seenIds,
    () => NONE,
  );
}
