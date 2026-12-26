/**
 * Walks that run into something. The crowd's walks are straight lines laid
 * over the plan of the city (people/generatePeople.ts), which knows its
 * streets but not every house corner, pier, tree or stall on them. As the
 * player comes near, each walk is tried against the very shapes the player
 * bumps into (physics.ts), and cut short to a stretch of it that is clear.
 * Whoever is on it keeps their place. Plain sums, no three.js.
 */
import { type Agent, walkChanged } from "../people/agents";
import { groundAt } from "../world/heightfield";
import type { Walk } from "./physics";

/** Walks are tried this near the player, metres: well before anyone on them
 * can be made out, and within what physics.ts builds. */
const REACH = 125;
/** Nearer, they are tried again now and then: stalls and rails are set up
 * only as the player comes. */
const AGAIN = 45;
const AGAIN_S = 7;
/** Milliseconds a frame spent on it; and just after arriving somewhere. */
const BUDGET = 1.2;
const HASTE = 5;
const HASTE_S = 3;
/** Metres between one look at the ground and the next, and, where something
 * is in the way, how closely it is gone over. */
const STEP = 3;
const FINE = 6;
/** The rays go this high: over a kerb or a step, into anything taller. */
const SHIN = 0.6;
/** No one walks up or down more than this in one bit. */
const CLIMB = 0.5;
/** How wide each is, the way they need, and the room they stop short with. */
const SIZE = {
  person: { half: 0.28, least: 2, stop: 0.4 },
  litter: { half: 0.85, least: 12, stop: 2.4 },
  cart: { half: 0.95, least: 16, stop: 4.4 },
} as const;

type Run = { from: number; to: number };

const heightAt = (a: Agent, x: number, z: number) =>
  Math.max(groundAt(x, z), a.yMin) + a.lift;

/** Under a roof, all of it: the inside of a house, which has no door. */
function indoors(walk: Walk, a: Agent, r: Run, ux: number, uz: number) {
  let under = 0;
  for (let i = 1; i <= 5; i++) {
    const s = r.from + ((r.to - r.from) * i) / 6;
    const x = a.ax + ux * s;
    const z = a.az + uz * s;
    const y = heightAt(a, x, z);
    const top = walk.floor(x, y, z, 45, 1);
    if (top !== null && top > y + 2.2) under++;
  }
  return under >= 4;
}

/** The stretches of a walk that are clear, or null if all of it is; and
 * whether some of it is too far off to tell. */
function clearRuns(a: Agent, walk: Walk, long: number) {
  const ux = (a.bx - a.ax) / long;
  const uz = (a.bz - a.az) / long;
  const { half } = SIZE[a.kind];
  const n = Math.ceil(long / STEP);
  const step = long / n;
  const bit = step / FINE;
  const shut = new Uint8Array(n * FINE);
  let blocked = false;
  let unknown = false;
  const floor = (s: number) => {
    const x = a.ax + ux * s;
    const z = a.az + uz * s;
    const y = heightAt(a, x, z);
    return walk.floor(x, y, z) ?? y;
  };
  /** Clear from one place on it to the next, all the way across? */
  const open = (s: number, y0: number, by: number, y1: number) => {
    const far = Math.hypot(by, y1 - y0);
    const dy = (y1 - y0) / far;
    const k = by / far;
    for (const off of [0, half, -half])
      if (
        walk.clearance(
          a.ax + ux * s - uz * off,
          y0 + SHIN,
          a.az + uz * s + ux * off,
          ux * k,
          dy,
          uz * k,
          far,
        ) < far
      )
        return false;
    return true;
  };
  let y = floor(0);
  for (let i = 0; i < n; i++) {
    const s = i * step;
    const next = floor(s + step);
    if (
      !walk.built(a.ax + ux * s, a.az + uz * s) ||
      !walk.built(a.ax + ux * (s + step), a.az + uz * (s + step))
    )
      unknown = true;
    else if (Math.abs(next - y) > 0.9 || !open(s, y, step, next)) {
      let y0 = y;
      for (let k = 0; k < FINE; k++) {
        const y1 = k === FINE - 1 ? next : floor(s + (k + 1) * bit);
        if (Math.abs(y1 - y0) > CLIMB || !open(s + k * bit, y0, bit, y1)) {
          shut[i * FINE + k] = 1;
          blocked = true;
        }
        y0 = y1;
      }
    }
    y = next;
  }
  if (!blocked) return { runs: null, unknown };
  const runs: Run[] = [];
  const { stop } = SIZE[a.kind];
  for (let i = 0; i < shut.length; ) {
    if (shut[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < shut.length && !shut[j]) j++;
    const r = {
      from: i * bit + (i > 0 ? stop : 0),
      to: j * bit - (j < shut.length ? stop : 0),
    };
    if (r.to - r.from > 0.3 && !indoors(walk, a, r, ux, uz)) runs.push(r);
    i = j;
  }
  return { runs, unknown };
}

const mod1 = (t: number) => ((t % 1) + 1) % 1;

/** Shut in on every side and from above: standing inside something. */
function walledIn(a: Agent, walk: Walk) {
  const y = heightAt(a, a.ax, a.az);
  const top = walk.floor(a.ax, y, a.az, 45, 1);
  if (top === null || top < y + 2.2) return false;
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3;
    if (
      walk.clearance(a.ax, y + 1, a.az, Math.sin(t), 0, Math.cos(t), 40) >= 40
    )
      return false;
  }
  return true;
}

/** Never out again. */
const gone = (a: Agent) => {
  a.lod = 2;
};

/**
 * Try one walk, and cut it if need be. `first`: no one has seen them yet, so
 * they may be put elsewhere on it. False if it has to wait.
 */
function mend(a: Agent, walk: Walk, time: number, first: boolean) {
  const dx = a.bx - a.ax;
  const dz = a.bz - a.az;
  const long = Math.hypot(dx, dz);
  if (a.speed <= 0 || long < 0.5) {
    if (first && walledIn(a, walk)) {
      gone(a);
      return "cut";
    }
    return "clear";
  }
  const { runs, unknown } = clearRuns(a, walk, long);
  if (!runs) return unknown ? "partly" : "clear";
  const t = mod1((time * a.speed) / (2 * long) + a.phase);
  const at = (t < 0.5 ? t * 2 : 2 - t * 2) * long;
  const { least } = SIZE[a.kind];
  // The one they are on, if it is any length; else the longest.
  const on = runs.find((r) => at >= r.from - 0.5 && at <= r.to + 0.5);
  let best = on && on.to - on.from >= least ? on : null;
  if (!best && !first) return "wait";
  if (!best || (first && best.to - best.from < 10))
    for (const r of runs)
      if (!best || r.to - r.from > best.to - best.from) best = r;
  if (!best || (a.kind !== "person" && best.to - best.from < least)) {
    gone(a);
    return "cut";
  }
  const ux = dx / long;
  const uz = dz / long;
  const { from, to } = best;
  const [ax, az] = [a.ax, a.az];
  if (to - from < least) {
    // Hardly a step to take: they stand there.
    const mid = (from + to) / 2;
    a.ax = ax + ux * mid;
    a.az = az + uz * mid;
    a.bx = a.ax + ux * 0.1;
    a.bz = a.az + uz * 0.1;
    a.speed = 0;
    return "cut";
  }
  a.ax = ax + ux * from;
  a.az = az + uz * from;
  a.bx = ax + ux * to;
  a.bz = az + uz * to;
  // In the same place, going the same way, by the same clock.
  const l = to - from;
  const s = Math.max(0, Math.min(1, (at - from) / l));
  a.phase = mod1(
    (t < 0.5 ? s / 2 : 1 - s / 2) - mod1((time * a.speed) / (2 * l)),
  );
  return unknown ? "partly cut" : "cut";
}

export function makeMender() {
  /** When each was last tried, seconds; those partly out of reach, again. */
  const tried = new Map<number, number>();
  const partly = new Set<number>();
  let queue: number[] = [];
  let fromX = Number.NaN;
  let fromZ = 0;
  let sorted = 0;
  let haste = 0;
  return {
    /** One frame. `cut` hears of each walk that has changed. */
    step(
      agents: readonly Agent[],
      walk: Walk,
      px: number,
      pz: number,
      time: number,
      cut: (i: number) => void,
    ) {
      const went = Math.hypot(px - fromX, pz - fromZ);
      if (!(went < 12) || time - sorted > 2) {
        if (!(went < 60)) haste = time + HASTE_S;
        if (!(went < 12)) {
          fromX = px;
          fromZ = pz;
        }
        sorted = time;
        const near: [number, number][] = [];
        agents.forEach((a, i) => {
          if (a.lod > 1 || a.lift > 1) return;
          const x = Math.max(
            Math.min(a.ax, a.bx) - px,
            px - Math.max(a.ax, a.bx),
            0,
          );
          if (x > REACH) return;
          const z = Math.max(
            Math.min(a.az, a.bz) - pz,
            pz - Math.max(a.az, a.bz),
            0,
          );
          const d = Math.hypot(x, z);
          if (d > REACH) return;
          const was = tried.get(i);
          if (
            was !== undefined &&
            time - was < (partly.has(i) ? 4 : d < AGAIN ? AGAIN_S : 1e9)
          )
            return;
          // Whoever has not been looked at comes first.
          near.push([i, d + (was === undefined ? 0 : REACH)]);
        });
        near.sort((p, q) => q[1] - p[1]);
        queue = near.map(([i]) => i);
      }
      const until = performance.now() + (time < haste ? HASTE : BUDGET);
      while (queue.length && performance.now() < until) {
        const i = queue.pop() as number;
        const a = agents[i];
        const how = mend(a, walk, time, !tried.has(i));
        tried.set(i, time);
        if (how.startsWith("partly")) partly.add(i);
        else partly.delete(i);
        if (!how.endsWith("cut")) continue;
        walkChanged(i);
        cut(i);
      }
    },
    left: () => queue.length,
    clear() {
      tried.clear();
      partly.clear();
      queue = [];
      fromX = Number.NaN;
    },
  };
}
