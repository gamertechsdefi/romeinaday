/**
 * The city watch, run on this device alone. They come along the way the
 * player ran, which is a way that can be run; cut straight across when they
 * see them; and look about where they lost them. Carts, riders and whoever
 * else is in the street they go round. No three.js.
 */
import {
  ABROAD,
  AFOOT,
  everyone,
  type Going,
  gap,
  MOUNTED,
  runsInto,
} from "../ride/steer";
import { HORSE_BODY } from "../walk/contact";
import type { Walk } from "../walk/physics";
import { groundAt } from "../world/heightfield";

export const GUARDS_MOST = 5;
/** They see this far, metres, with nothing in the way. */
const SIGHT = 48;
/** Metres between the marks of the player's way, and how many are kept. */
const STEP = 1.2;
const KEEP = 110;
/** How near they strike: man to man; from a horse at someone on foot; from
 * the ground at a rider; and from one horse to another, nose to tail. */
const ARM = 1.35;
const ARM_DOWN = 2.1;
const ARM_UP = 2.4;
const ARM_BOTH = 2.85;
/** Seconds ahead that they look at what moves, and in what steps. */
const LOOK = 1.4;
const LOOKS = 0.2;
/** Seconds from the start of a blow until it lands. */
const SWING = 0.35;
/** What they allow someone on foot, and someone on a horse: seconds between
 * one man's blows, how many can get at them at once, and how far they may
 * have got from a blow, metres, and still be hit. */
const ON_FOOT = { gap: 1.9, most: 2, slip: 0.25 };
const ON_HORSE = { gap: 1.5, most: 3, slip: 0.35 };
/** Felled, a watchman lies this long. */
const LIES = 6;
/** When it is over they go their way, and are gone after so long. */
const LEAVES = 7;
/** The ground this low is under the river: no further in than this. */
const KNEE_DEEP = -0.45;
/** Lost for this long, a watchman gives up his own search. */
const SEARCH = 14;

export type Guard = {
  on: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  mounted: boolean;
  sees: boolean;
  /** Seconds since he saw them. */
  lost: number;
  /** The mark on the player's way he makes for, counted from the first. */
  mark: number;
  think: number;
  wind: number;
  /** The way round what is in front of him, radians. */
  dodge: number;
  /** 0..100. */
  health: number;
  /** Until his next blow; until one begun lands, or -1; when it began, ms. */
  cool: number;
  lands: number;
  struck: number;
  /** Seconds left to lie where he fell. */
  down: number;
  /** Seconds since there was nothing more for him to do here. */
  idle: number;
};

export const GUARDS: Guard[] = Array.from({ length: GUARDS_MOST }, () => ({
  on: false,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  speed: 0,
  mounted: false,
  sees: false,
  lost: 0,
  mark: 0,
  think: 0,
  wind: 0,
  dodge: 0,
  health: 100,
  cool: 0,
  lands: -1,
  struck: 0,
  down: 0,
  idle: 0,
}));

/** Driven back along (nx, nz), as far as there is room, and off his stroke. */
export function shoveGuard(
  g: Guard,
  walk: Walk,
  nx: number,
  nz: number,
  by: number,
) {
  const far = walk.clearance(g.x, g.y + 0.9, g.z, nx, 0, nz, by + 0.4) - 0.4;
  g.x += nx * Math.max(0, far);
  g.z += nz * Math.max(0, far);
  g.speed = 0;
  g.lands = -1;
}

/** The player's blow at one of them. True if it felled him. */
export function hitGuard(g: Guard, blow: number) {
  g.health = Math.max(0, g.health - blow);
  if (g.health > 0) return false;
  Object.assign(g, { down: LIES, speed: 0, lands: -1, sees: false });
  return true;
}

type Quarry = {
  x: number;
  y: number;
  z: number;
  /** Which way they go. */
  yaw: number;
  riding: boolean;
  speed: number;
  /** Out of sight, lying low somewhere. */
  hidden: boolean;
  /** Among the crowd at a show, where the watch does not go. */
  crowd: boolean;
  /** Knocked down or dead: there is no more to do to them. */
  down: boolean;
};

/** Where one of them is, for everyone else who minds the traffic. */
function tell(i: number, g: Guard) {
  if (!g.on) {
    ABROAD.delete(`guard${i}`);
    return;
  }
  ABROAD.set(`guard${i}`, {
    x: g.x,
    z: g.z,
    yaw: g.yaw,
    pace: g.speed,
    turn: 0,
    fore: g.mounted ? HORSE_BODY.fore : 0,
    aft: g.mounted ? HORSE_BODY.aft : 0,
    r: g.mounted ? HORSE_BODY.r : AFOOT.r,
    waited: g.mounted,
  });
}

const about: Going[] = [];
const turn = (a: number, b: number) =>
  Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function makeChase(walk: Walk) {
  let way: { x: number; y: number; z: number }[] = [];
  /** How many marks have been dropped off the start of the way. */
  let gone = 0;
  let next = 2.5;

  const end = () => gone + way.length - 1;

  function remember(q: Quarry) {
    const last = way.at(-1);
    const d = last ? Math.hypot(q.x - last.x, q.z - last.z) : 99;
    if (last && d < STEP) return;
    // Taken somewhere else at once: what came before leads nowhere.
    if (d > 8) {
      gone += way.length;
      way = [];
    }
    way.push({ x: q.x, y: q.y, z: q.z });
    if (way.length > KEEP) {
      way.shift();
      gone++;
    }
  }

  function sees(g: Guard, q: Quarry) {
    if (q.hidden || q.crowd) return false;
    const dx = q.x - g.x;
    const dy = q.y + 1.2 - (g.y + 1.5);
    const dz = q.z - g.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > SIGHT) return false;
    if (d < 1) return true;
    return (
      walk.clearance(g.x, g.y + 1.5, g.z, dx / d, dy / d, dz / d, d, true) >
      d - 0.6
    );
  }

  function enter(g: Guard, i: number, q: Quarry, mounted: boolean) {
    let at: { x: number; y: number; z: number } | null = null;
    // Not where a cart or somebody else is just now.
    everyone(`guard${i}`, about);
    const taken = (x: number, z: number) =>
      about.some((o) => gap(x, z, Math.atan2(q.x - x, q.z - z), o) < 0.6);
    // From behind, along the way they came…
    if (i % 2 === 0)
      for (let k = way.length - 1; k >= 0; k--) {
        const m = way[k];
        const d = Math.hypot(m.x - q.x, m.z - q.z);
        if (d > 20 && d < 60 && m.y > KNEE_DEEP && !taken(m.x, m.z)) {
          at = m;
          break;
        }
      }
    // …or out of a street that is open to them.
    if (!at) {
      let best = 0;
      for (let k = 0; k < 14; k++) {
        const a = q.yaw + ((k + (i * 5) / 14) / 14) * Math.PI * 2;
        const sx = Math.sin(a);
        const sz = Math.cos(a);
        const far =
          walk.clearance(q.x, q.y + 1.4, q.z, sx, 0, sz, 36, true) - 1.5;
        if (far < 11 || far <= best + (i % 3)) continue;
        const x = q.x + sx * far;
        const z = q.z + sz * far;
        const y = walk.floor(x, q.y, z, 5, 9);
        if (y === null || y < KNEE_DEEP || Math.abs(y - q.y) > 5) continue;
        if (taken(x, z)) continue;
        best = far;
        at = { x, y, z };
      }
    }
    if (!at) return false;
    Object.assign(g, at, {
      on: true,
      mounted,
      yaw: Math.atan2(q.x - at.x, q.z - at.z),
      speed: 1,
      sees: false,
      lost: 0,
      mark: way.indexOf(at) >= 0 ? gone + way.indexOf(at) : end(),
      think: i * 0.05,
      wind: 6 + i,
      dodge: 0,
      health: 100,
      cool: 0.3,
      lands: -1,
      down: 0,
      idle: 0,
    });
    return true;
  }

  function run(g: Guard, i: number, q: Quarry, stars: number, dt: number) {
    g.think -= dt;
    if (g.think <= 0) {
      g.think = 0.18;
      g.sees = sees(g, q);
    }
    if (g.sees) {
      g.lost = 0;
      g.mark = end();
    } else g.lost += dt;

    // Where to: them, or on along their way, or here, looking about.
    let tx = q.x;
    let tz = q.z;
    let looking = false;
    if (!g.sees) {
      g.mark = Math.max(gone, g.mark);
      while (g.mark < end()) {
        const m = way[g.mark - gone];
        if (Math.hypot(m.x - g.x, m.z - g.z) > (g.mounted ? 2.6 : 1.5)) break;
        g.mark++;
      }
      const m = way[g.mark - gone];
      if (m) {
        tx = m.x;
        tz = m.z;
      }
      looking =
        (q.hidden || q.crowd) && Math.hypot(tx - g.x, tz - g.z) < 3 + i * 0.7;
    }
    // Done here: off on their way, at a walk.
    const leaving = stars === 0 && !q.down;
    if (leaving) {
      g.idle += dt;
      if (g.idle > LEAVES) g.on = false;
      tx = 2 * g.x - q.x;
      tz = 2 * g.z - q.z;
    } else g.idle = 0;
    const want = Math.atan2(tx - g.x, tz - g.z);
    const d = Math.hypot(tx - g.x, tz - g.z);

    // He is quick for a while, then has to get his breath.
    g.wind -= dt;
    if (g.wind < -4) g.wind = 7 + i;
    const legs = 3.7 + 0.35 * Math.min(3, stars) + (g.wind > 0 ? 0.25 : -0.5);
    // After a rider their horses gather speed too, a little less of it.
    const chasing = 9.2 + 0.7 * Math.max(0, q.speed - 9.2);
    let pace = g.mounted ? (q.riding ? chasing : 5.3) : legs;
    // Slower while he swings: a runner can still slip away from it.
    if (g.lands >= 0) pace *= 0.6;
    // An arm's length off is near enough.
    if (looking || q.down || (g.sees && d < (g.mounted ? 2 : 0.95))) pace = 0;
    if (leaving) pace = 1.5;

    // Round whatever stands in front of him.
    const reach = (g.mounted ? 2.4 : 1.1) + g.speed * 0.22;
    const me = g.mounted ? MOUNTED : AFOOT;
    // Of his fellows on foot he only keeps a pace apart, further down.
    const met = everyone(`guard${i}`, about).filter(
      (o) =>
        (o.fore > 0 || g.mounted) && (o.x - g.x) ** 2 + (o.z - g.z) ** 2 < 625,
    );
    const now = met.map((o) => gap(g.x, g.z, g.yaw, o, me));
    /** Whether nobody will be in the way there, before he is where he is going. */
    const free = (a: number) => {
      const v = Math.max(g.speed, 2);
      for (let t = LOOKS; t <= LOOK && v * t < d - 1; t += LOOKS)
        for (let k = 0; k < met.length; k++) {
          const o = met[k];
          const yaw = o.yaw + o.turn * t;
          const then = {
            ...o,
            yaw,
            x: o.x + Math.sin(yaw) * o.pace * t,
            z: o.z + Math.cos(yaw) * o.pace * t,
          };
          const x = g.x + Math.sin(a) * v * t;
          const z = g.z + Math.cos(a) * v * t;
          if (gap(x, z, a, then, me) < Math.min(0.2, now[k] - 0.05))
            return false;
        }
      return true;
    };
    const open = (a: number) =>
      free(a) &&
      walk.clearance(
        g.x,
        g.y + 0.95,
        g.z,
        Math.sin(a),
        0,
        Math.cos(a),
        Math.min(reach, Math.max(0.8, d)),
      ) >=
        Math.min(reach, Math.max(0.8, d)) - 0.05;
    let go = want;
    if (!looking && pace > 0 && !open(want)) {
      const first = g.dodge >= 0 ? 1 : -1;
      for (const off of [0.45, 0.9, 1.4, 1.9, 2.5]) {
        if (open(want + off * first)) {
          g.dodge = off * first;
          break;
        }
        if (open(want - off * first)) {
          g.dodge = -off * first;
          break;
        }
      }
      go = want + g.dodge;
    }
    if (looking && !leaving) go = g.yaw + 1.1 * dt * (i % 2 ? 1 : -1) * 3;
    const most = (g.mounted ? 2.8 : 8) * dt;
    const off = turn(g.yaw, go);
    // Nor do they turn, or step, into anyone: not the one they are after either.
    if (!q.crowd)
      met.push({
        x: q.x,
        z: q.z,
        yaw: q.yaw,
        pace: 0,
        turn: 0,
        fore: q.riding ? HORSE_BODY.fore : 0,
        aft: q.riding ? HORSE_BODY.aft : 0,
        r: q.riding ? HORSE_BODY.r : AFOOT.r,
      });
    const yaw = g.yaw + Math.max(-most, Math.min(most, off));
    if (!runsInto(g, { x: g.x, z: g.z, yaw }, met, me)) g.yaw = yaw;
    pace *= Math.max(0.25, Math.cos(off));
    g.speed += Math.max(-12 * dt, Math.min(7 * dt, pace - g.speed));

    let nx = g.x + Math.sin(g.yaw) * g.speed * dt;
    let nz = g.z + Math.cos(g.yaw) * g.speed * dt;
    // Not through one another.
    for (const o of GUARDS) {
      if (o === g || !o.on) continue;
      const ax = nx - o.x;
      const az = nz - o.z;
      const a = Math.hypot(ax, az);
      if (a > 0.01 && a < 1.2) {
        nx += (ax / a) * (1.2 - a) * 0.3;
        nz += (az / a) * (1.2 - a) * 0.3;
      }
    }
    if (runsInto(g, { x: nx, z: nz, yaw: g.yaw }, met, me)) {
      g.speed *= 0.5;
      // Back a step, for room to turn.
      nx = g.x - Math.sin(g.yaw) * 0.8 * dt;
      nz = g.z - Math.cos(g.yaw) * 0.8 * dt;
      if (
        g.sees && d < 3.2
          ? true
          : runsInto(g, { x: nx, z: nz, yaw: g.yaw }, met, me)
      ) {
        nx = g.x;
        nz = g.z;
      }
    }
    const step = Math.hypot(nx - g.x, nz - g.z);
    if (step > 1e-4) {
      const ux = (nx - g.x) / step;
      const uz = (nz - g.z) / step;
      const room = walk.clearance(g.x, g.y + 0.95, g.z, ux, 0, uz, step + 0.35);
      const y = walk.floor(nx, g.y, nz, 1.1, 3) ?? groundAt(nx, nz);
      // In boots and a cap, he does not swim after them.
      if (room >= step + 0.3 && y - g.y < 0.9 && y > KNEE_DEEP) {
        g.x = nx;
        g.z = nz;
        g.y += (y - g.y) * Math.min(1, dt * 14);
      } else {
        g.speed *= 0.5;
        g.dodge = -g.dodge || 0.9;
      }
    }

    if (g.lost > SEARCH || Math.hypot(q.x - g.x, q.z - g.z) > 95) g.on = false;
  }

  return {
    /**
     * One frame. `stars` is how much they are wanted, 0 to 5; `fresh` how
     * long since the last crime or the last sight of them, seconds.
     */
    update(q: Quarry, stars: number, fresh: number, dt: number) {
      if (!q.crowd) remember(q);
      if (stars === 0) next = 2.5;
      const out = GUARDS.filter((g) => g.on).length;
      next -= dt;
      if (next <= 0 && out < stars && fresh < 9 && !q.crowd && !q.down) {
        const i = GUARDS.findIndex((g) => !g.on);
        const riders = GUARDS.filter((g) => g.on && g.mounted).length;
        // The first of them is on foot, unless there is a horse to catch.
        const mounted = q.riding
          ? riders < Math.max(1, stars - 2)
          : out > 0 && riders < stars - 2;
        next = enter(GUARDS[i], i, q, mounted) ? 3.5 : 0.8;
      }
      let seen = false;
      const hits: Guard[] = [];
      const ease = q.riding ? ON_HORSE : ON_FOOT;
      GUARDS.forEach((g, i) => {
        if (!g.on) return;
        if (g.down > 0) {
          g.down -= dt;
          if (g.down <= 0) g.on = false;
          tell(i, g);
          return;
        }
        run(g, i, q, stars, dt);
        tell(i, g);
        if (!g.on || stars === 0 || q.down) {
          g.lands = -1;
          return;
        }
        seen ||= g.sees;
        g.cool -= dt;
        const arm = g.mounted
          ? q.riding
            ? ARM_BOTH
            : ARM_DOWN
          : q.riding
            ? ARM_UP
            : ARM;
        const near = (more: number) =>
          g.sees &&
          Math.abs(g.y - q.y) < 1.6 &&
          Math.hypot(q.x - g.x, q.z - g.z) < arm + more;
        if (g.lands >= 0) {
          g.lands -= dt;
          if (g.lands < 0 && near(ease.slip)) hits.push(g);
        } else if (
          g.cool <= 0 &&
          near(0) &&
          GUARDS.filter((o) => o.on && o.lands >= 0).length < ease.most
        ) {
          g.lands = SWING;
          g.cool = ease.gap;
          g.struck = Date.now();
        }
      });
      return { seen, hits };
    },
    /** How near the nearest of them is. */
    nearest(x: number, z: number) {
      let d = Number.POSITIVE_INFINITY;
      for (const g of GUARDS)
        if (g.on) d = Math.min(d, Math.hypot(g.x - x, g.z - z));
      return d;
    },
    clear() {
      GUARDS.forEach((g, i) => {
        g.on = false;
        tell(i, g);
      });
      next = 2.5;
    },
  };
}
