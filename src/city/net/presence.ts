/**
 * The other players, as the server last described them: who they are, and
 * a short history of where they were, for drawing them a little in the past
 * and moving them smoothly between snapshots. Plain objects read each frame;
 * React only hears when the set of players seen changes.
 */
import { useSyncExternalStore } from "react";
import { FLAG, type PublicPlayer, type Seen } from "./protocol";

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
  who: PublicPlayer | null;
  samples: Sample[];
  /** The last thing they said, and when (local ms). */
  said: { text: string; at: number } | null;
};

/** Drawn this far behind the server's clock, to have two samples to blend. */
export const DELAY_MS = 150;

const remotes = new Map<string, Remote>();
const roster = new Map<string, PublicPlayer>();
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

export function resetPresence(players: PublicPlayer[] = []) {
  remotes.clear();
  roster.clear();
  for (const p of players) roster.set(p.id, p);
  seenIds = [];
  changed();
}

export function playerJoined(p: PublicPlayer) {
  roster.set(p.id, p);
  const r = remotes.get(p.id);
  if (r) r.who = p;
}

export function playerLeft(id: string) {
  roster.delete(id);
  if (remotes.delete(id)) {
    seenIds = seenIds.filter((x) => x !== id);
    changed();
  }
}

export function snapshot(t: number, seen: Seen[]) {
  const ids: string[] = [];
  for (const [id, x, y, z, yaw, speed, flags] of seen) {
    ids.push(id);
    let r = remotes.get(id);
    if (!r) {
      r = { id, who: roster.get(id) ?? null, samples: [], said: null };
      remotes.set(id, r);
    }
    r.samples.push({ t, x, y, z, yaw, speed, flags });
    if (r.samples.length > 20) r.samples.splice(0, r.samples.length - 20);
  }
  // Out of sight: forgotten until seen again.
  for (const id of remotes.keys()) if (!ids.includes(id)) remotes.delete(id);
  const same =
    ids.length === seenIds.length && ids.every((id, i) => id === seenIds[i]);
  if (!same) {
    seenIds = ids;
    changed();
  }
}

export function said(from: string, text: string) {
  const r = remotes.get(from);
  if (r) r.said = { text, at: Date.now() };
}

export function remote(id: string) {
  return remotes.get(id);
}

export function nameOf(id: string) {
  return roster.get(id)?.name ?? null;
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
