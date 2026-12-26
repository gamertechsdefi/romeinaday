/**
 * How riders find their way through the traffic: a horse is quick on its
 * feet and an ox cart is not, so it is they who go round. A few times a
 * second each looks some seconds ahead, tries where in the street to ride and
 * how fast, and takes whatever is clear and least trouble. Plain sums, no
 * three.js.
 */
import { HORSE_BODY } from "../walk/contact";

/** Something on the move that a rider keeps clear of. */
export type Going = {
  x: number;
  z: number;
  yaw: number;
  /** Metres and radians per second. */
  pace: number;
  turn: number;
  fore: number;
  aft: number;
  r: number;
  /** Seconds until it turns about on the spot, if it is to. */
  about?: number;
  /** Carts pull up for it (walk/traffic.ts). */
  waited?: boolean;
};

export type Rides = {
  path: [number, number][];
  /** How far along it, and which way they go. */
  s: number;
  dir: 1 | -1;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** What they like to go at. */
  pace: number;
  /** Off the line, to the right of the way it runs; where they mean to be,
   * and at what share of their pace. */
  side: number;
  aim: number;
  gait: number;
  /** The way the line runs where they are, turning smoothly at a bend. */
  heading: number;
  /** Seconds until they look again; and that they have got nowhere. */
  look: number;
  stuck: number;
  /** Seconds they have stood wedged against something. */
  jam: number;
};

/** The carts and litters about just now, said each frame by those who draw
 * them (walk/Townspeople.tsx). */
export const CARTS: Going[] = [];
/** Everyone else who is out in the streets and not one of the crowd, by name:
 * riders, the watch, other players. Each says where it is every frame, and
 * takes itself off when it is gone. */
export const ABROAD = new Map<string, Going>();
/** All of them but one, into `out`. */
export function everyone(but: string, out: Going[]) {
  out.length = 0;
  out.push(...CARTS);
  for (const [key, g] of ABROAD) if (key !== but) out.push(g);
  return out;
}

/** Seconds looked ahead, and between one look and the next. */
const AHEAD = 5.4;
const EVERY = 0.3;
const AGAIN = 0.22;
/** As far off their line as they go, metres; and in what steps. */
export const ASIDE = 4;
const APART = 0.8;
/** The last is reining back, where there is no way by. */
const GAITS = [1, 0.5, 0, -0.4];
/** Clear by so much is well clear; by less than this is a collision. */
const WELL = 0.55;
const TOUCHING = 0.15;
/** Nobody takes a step that leaves less than this. */
const CLEAR = 0.05;
/** Got nowhere for so long, they turn back. */
const ENOUGH = 2.5;
/** Wedged for so long, they go this much nearer the wall than they like. */
const JAMMED = 1.5;
const SQUEEZE = 0.3;
/** The points a body is measured from, along its length, and its half width. */
export const MOUNTED = {
  at: [-HORSE_BODY.aft, 0, HORSE_BODY.fore],
  r: HORSE_BODY.r,
};
export const AFOOT = { at: [0], r: 0.3 };

const spot = { x: 0, z: 0, dx: 0, dz: 1, len: 0 };
/** The point `s` metres along a way, which way it runs there, and its length. */
export function along(path: [number, number][], s: number) {
  let left = s;
  let found = false;
  spot.len = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const dx = path[i][0] - ax;
    const dz = path[i][1] - az;
    const l = Math.hypot(dx, dz) || 1;
    spot.len += l;
    if (found) continue;
    if (left <= l || i === path.length - 1) {
      const k = Math.min(1, left / l);
      Object.assign(spot, {
        x: ax + dx * k,
        z: az + dz * k,
        dx: dx / l,
        dz: dz / l,
      });
      found = true;
    }
    left -= l;
  }
  return spot;
}

/** Room between a horse, or a man, at (x, z) facing `yaw` and something, now. */
export function gap(x: number, z: number, yaw: number, g: Going, me = MOUNTED) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const gs = Math.sin(g.yaw);
  const gc = Math.cos(g.yaw);
  let least = Number.POSITIVE_INFINITY;
  for (const q of me.at) {
    const rx = x + sin * q - g.x;
    const rz = z + cos * q - g.z;
    const t = Math.max(-g.aft, Math.min(g.fore, rx * gs + rz * gc));
    least = Math.min(least, Math.hypot(rx - gs * t, rz - gc * t));
  }
  return least - g.r - me.r;
}

type Stance = { x: number; z: number; yaw: number };
/** Whether going from one stance to another would run into any of them. Out of
 * one already too near, every way but nearer is free. */
export function runsInto(
  from: Stance,
  to: Stance,
  others: readonly Going[],
  me = MOUNTED,
) {
  for (const g of others) {
    const reach = g.r + Math.max(g.fore, g.aft) + 2;
    if ((to.x - g.x) ** 2 + (to.z - g.z) ** 2 > reach * reach) continue;
    const room = gap(to.x, to.z, to.yaw, g, me);
    if (room < CLEAR && room < gap(from.x, from.z, from.yaw, g, me) - 1e-4)
      return true;
  }
  return false;
}

/** Sideways, metres per second, at some pace forward. */
const nimble = (speed: number) =>
  0.3 + 1.2 * Math.min(1, Math.abs(speed) / 1.6);

/** Where in the street, and how fast. */
function decide(
  r: Rides,
  others: readonly Going[],
  left: number,
  right: number,
  rest: number,
) {
  const steps = Math.round(AHEAD / EVERY);
  // Where everything will be, once for all the tries.
  const then = others.map((g) => {
    let { x, z, yaw } = g;
    return Array.from({ length: steps }, (_, k) => {
      yaw += g.turn * EVERY;
      if (g.about !== undefined && Math.floor(g.about / EVERY) === k)
        yaw += Math.PI;
      x += Math.sin(yaw) * g.pace * EVERY;
      z += Math.cos(yaw) * g.pace * EVERY;
      return { ...g, x, z, yaw };
    });
  });
  const now = others.map((g) => gap(r.x, r.z, r.yaw, g));
  const line: { x: number; z: number; yaw: number; dx: number; dz: number }[] =
    [];
  let best = Number.POSITIVE_INFINITY;
  let aim = r.aim;
  let gait = r.gait;
  for (const g of GAITS) {
    // The line under them, at this gait.
    line.length = 0;
    let s = r.s;
    let v = r.speed;
    const { len } = along(r.path, s);
    const speeds: number[] = [];
    for (let k = 0; k < steps; k++) {
      v += Math.max(-7 * EVERY, Math.min(2.5 * EVERY, r.pace * g - v));
      s = Math.max(0, Math.min(len, s + r.dir * v * EVERY));
      const p = along(r.path, s);
      speeds.push(v);
      line.push({
        x: p.x,
        z: p.z,
        dx: p.dx,
        dz: p.dz,
        yaw: Math.atan2(p.dx * r.dir, p.dz * r.dir),
      });
    }
    for (let i = -5; i <= 5; i++) {
      let side = rest + i * APART;
      // Not past the wall; but right up to it, if that is nearer than a step.
      const over = Math.max(side - right, -left - side);
      if (i !== 0 && over > 0.01) {
        if (over > APART - 0.1) continue;
        side = Math.max(-left, Math.min(right, side));
      }
      let cost =
        (1 - g) * 4 +
        Math.abs(side - rest) * 0.35 +
        Math.abs(side - r.aim) * 0.3 +
        Math.abs(g - r.gait) * 0.4 -
        // To the right, when it is all one.
        (i * r.dir > 0 ? 0.12 : 0);
      let at = r.side;
      for (let k = 0; k < steps && cost < best; k++) {
        const most = nimble(speeds[k]) * EVERY;
        at += Math.max(-most, Math.min(most, side - at));
        const p = line[k];
        const x = p.x - p.dz * at;
        const z = p.z + p.dx * at;
        let hit = false;
        for (let i = 0; i < then.length; i++) {
          const g = then[i][k];
          const reach = g.r + Math.max(g.fore, g.aft) + 2;
          if ((x - g.x) ** 2 + (z - g.z) ** 2 > reach * reach) continue;
          const room = gap(x, z, p.yaw, g);
          // Too near as it is: nearer still is what counts.
          if (room < Math.min(TOUCHING, now[i] - 0.05)) hit = true;
          else if (room < WELL) cost += (WELL - room) * 1.5;
        }
        if (hit) {
          cost += 60 + (steps - k) * 12;
          break;
        }
      }
      if (cost < best) {
        best = cost;
        aim = side;
        gait = g;
      }
    }
  }
  r.aim = aim;
  r.gait = gait;
}

/**
 * One step on. `room` says how far there is to the left and right of the line
 * where they are, less than none if it runs too near a wall; `held` that
 * someone stands right before them.
 */
export function advance(
  r: Rides,
  others: readonly Going[],
  room: () => [left: number, right: number],
  held: boolean,
  dt: number,
) {
  const from = { ...r };
  const p = { ...along(r.path, r.s) };
  const { len } = p;
  // Round at the end of it.
  if (r.s < 3 && r.dir < 0) r.dir = 1;
  else if (r.s > len - 3 && r.dir > 0) r.dir = -1;
  const runs = Math.atan2(p.dx, p.dz);
  const bend = Math.atan2(
    Math.sin(runs - r.heading),
    Math.cos(runs - r.heading),
  );
  r.heading += Math.max(-1.2 * dt, Math.min(1.2 * dt, bend));

  r.look -= dt;
  if (r.look <= 0) {
    r.look = AGAIN;
    const near = others.filter(
      (g) => (g.x - r.x) ** 2 + (g.z - r.z) ** 2 < 34 * 34,
    );
    let [left, right] = room();
    const wedged =
      Math.abs(r.speed) < 0.3 &&
      !held &&
      near.some((g) => gap(r.x, r.z, r.yaw, g) < 1.6);
    r.jam = wedged ? r.jam + AGAIN : Math.max(0, Math.min(5, r.jam) - AGAIN);
    if (r.jam > JAMMED) {
      left += SQUEEZE;
      right += SQUEEZE;
    }
    // On their line, or as far off it as keeps them from the wall.
    const rest =
      left + right < 0
        ? (right - left) / 2
        : Math.max(-left, Math.min(right, 0));
    if (near.length) decide(r, near, left, right, rest);
    else {
      r.aim = rest;
      r.gait = 1;
    }
  }

  // No way by, and none on: back the way they came.
  r.stuck = r.gait <= 0 && !held ? r.stuck + dt : Math.max(0, r.stuck - dt);
  if (r.stuck > ENOUGH) {
    r.stuck = 0;
    if (r.s > 4 && r.s < len - 4) {
      r.dir = r.dir > 0 ? -1 : 1;
      r.gait = 1;
      r.look = 0;
    }
  }

  // They pull up for anyone in the way.
  const facing = Math.atan2(p.dx * r.dir, p.dz * r.dir);
  const about = Math.atan2(Math.sin(facing - r.yaw), Math.cos(facing - r.yaw));
  const pace = held ? 0 : r.pace * r.gait * Math.max(0.15, Math.cos(about));
  r.speed += Math.max(-7 * dt, Math.min(2.5 * dt, pace - r.speed));
  const most = held ? 0.45 : nimble(r.speed);
  // Easing in to where they mean to be.
  const drift = Math.max(-most, Math.min(most, (r.aim - r.side) * 1.6));
  r.side += drift * dt;
  r.s = Math.max(
    0,
    Math.min(len, r.s + r.dir * r.speed * Math.max(0, Math.cos(about)) * dt),
  );
  const put = () => {
    along(r.path, r.s);
    r.x = spot.x - Math.cos(r.heading) * r.side;
    r.z = spot.z + Math.sin(r.heading) * r.side;
  };
  put();
  // The horse faces the way it goes.
  const on = Math.max(r.speed, 1);
  const want = Math.atan2(
    p.dx * r.dir * on - Math.cos(r.heading) * drift,
    p.dz * r.dir * on + Math.sin(r.heading) * drift,
  );
  const off = Math.atan2(Math.sin(want - r.yaw), Math.cos(want - r.yaw));
  r.yaw += Math.max(-1.7 * dt, Math.min(1.7 * dt, off));

  // Whatever they meant to do, never into anyone: only on, only aside, only
  // round, or not at all.
  if (!runsInto(from, r, others)) return;
  const { s, side, yaw } = r;
  for (const only of [
    { s, side: from.side, yaw },
    { s: from.s, side, yaw },
    { s, side: from.side, yaw: from.yaw },
    { s: from.s, side, yaw: from.yaw },
    { s: from.s, side: from.side, yaw },
    // A step back, or on, for room to turn.
    { s: Math.max(0, Math.min(len, from.s - r.dir * 0.7 * dt)), side, yaw },
    {
      s: Math.max(0, Math.min(len, from.s - r.dir * 0.7 * dt)),
      side: from.side,
      yaw: from.yaw,
    },
  ]) {
    Object.assign(r, only);
    put();
    if (runsInto(from, r, others)) continue;
    if (only.s !== s) r.speed = 0;
    return;
  }
  Object.assign(r, {
    s: from.s,
    side: from.side,
    yaw: from.yaw,
    heading: from.heading,
    x: from.x,
    z: from.z,
    speed: 0,
  });
}

/** How another player's place is eased aside, metres. */
export type Aside = { x: number; z: number };
/** Seconds ahead that it is looked at. */
const SOON = [0, 0.25, 0.5, 0.75, 1.1, 1.5];
/**
 * Other players are where their own device says; but a cart that has waited,
 * or borne aside, is not in quite the same place on theirs. So here they are
 * drawn a little to one side of it. (x, z) is where they are said to be.
 */
export function easeAside(
  p: { x: number; z: number; yaw: number; speed: number },
  riding: boolean,
  on: boolean,
  aside: Aside,
  dt: number,
) {
  let wx = 0;
  let wz = 0;
  const me = riding ? MOUNTED : AFOOT;
  const long = riding ? HORSE_BODY.fore : 0;
  const px = Math.sin(p.yaw);
  const pz = Math.cos(p.yaw);
  let least = 0.02;
  if (on)
    for (const g of CARTS) {
      if ((g.x - p.x) ** 2 + (g.z - p.z) ** 2 > 18 * 18) continue;
      const gx = Math.sin(g.yaw);
      const gz = Math.cos(g.yaw);
      const same = px * gx + pz * gz;
      // Right across its way at speed: aside would be no help.
      if (p.speed > 2 && Math.abs(same) < 0.5) continue;
      const wide =
        g.r + me.r + 0.1 + long * Math.sqrt(Math.max(0, 1 - same * same));
      for (const t of SOON) {
        const rx = p.x + px * p.speed * t - g.x - gx * g.pace * t;
        const rz = p.z + pz * p.speed * t - g.z - gz * g.pace * t;
        const at = rx * gx + rz * gz;
        const end = g.r + me.r + long;
        if (at < -g.aft - end || at > g.fore + end) continue;
        const across = rx * gz - rz * gx;
        // Off to the side they are on already, once they have been moved.
        const been = across + aside.x * gz - aside.z * gx;
        const by = (been < 0 ? -wide : wide) - across;
        if (Math.abs(across) >= wide || Math.abs(by) <= least) continue;
        least = Math.abs(by);
        wx = gz * by;
        wz = -gx * by;
      }
    }
  const dx = wx - aside.x;
  const dz = wz - aside.z;
  const d = Math.hypot(dx, dz);
  const k = d > 1e-4 ? Math.min(1, ((wx || wz ? 3.5 : 1.2) * dt) / d) : 1;
  aside.x += dx * k;
  aside.z += dz * k;
}
