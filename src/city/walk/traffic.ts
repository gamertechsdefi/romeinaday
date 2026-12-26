/**
 * Carts and litters making way for one another. Each goes to and fro along a
 * line of its own, by the clock (people/motion.ts). Near the player it keeps
 * to that line only roughly: it comes about in a loop at the end of its way,
 * instead of on the spot; bears aside for one it meets, or passes, on the
 * same road; and waits for one that crosses its way or is turning in it, and
 * for a horse that stands before it.
 * Plain sums, no three.js.
 */

/** Its way: from a to b and back, and how it is shaped. */
export type Way = {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  speed: number;
  phase: number;
  /** How far it reaches before and behind, and to each side. */
  fore: number;
  aft: number;
  r: number;
};

/** One on its way, and how it differs from its line just now. */
export type Mover = {
  way: Way;
  x: number;
  z: number;
  yaw: number;
  /** Metres per second it really goes. */
  pace: number;
  /** Behind its time, metres of the way; and off its line, to its right. */
  lag: number;
  side: number;
  /** How far it may bear to the left and to the right. */
  left: number;
  right: number;
  /** The loops it turns in, at b and at a. */
  loops: [number, number];
  turning: boolean;
  /** Seconds it has been known: it takes its place at once, at first. */
  known: number;
  /** Which way the line goes where it is. */
  dx: number;
  dz: number;
  drift: number;
  held: boolean;
  beside: boolean;
};

/** Half the way round a loop, for a radius of one. */
const LOOP = (7 * Math.PI) / 6;
/** How soon they mind each other, metres between their ends. */
const SEEN = 13;
/** Room left between two that pass. */
const ROOM = 0.35;
const BEAR = 0.62;
/** Nobody waits longer than this, metres of their way; and what they make up. */
const PATIENCE = 30;
const HASTE = 0.22;
const TURN = 0.9;

/**
 * On a loop of radius `r`, `s` metres in: a little to the right, round to the
 * left, and out again where it came in. [along, to the left, heading].
 */
function loop(r: number, s: number): [number, number, number] {
  const a = s / r;
  const third = Math.PI / 3;
  if (a < third) return [Math.sin(a) * r, -(1 - Math.cos(a)) * r, -a];
  if (a < third * 6) {
    const h = a - third * 2;
    return [(Math.sqrt(3) + Math.sin(h)) * r, -Math.cos(h) * r, h];
  }
  // The way out is the way in, seen in a mirror.
  const [x, y, h] = loop(r, Math.max(0, third * 7 - a) * r);
  return [x, -y, Math.PI - h];
}

/** The widest loop there is length for on this way. */
export const widest = (w: Way, r: number) =>
  Math.min(r, Math.hypot(w.bx - w.ax, w.bz - w.az) / (LOOP * 2.05));

/** Where it would be with no one in its way: into `m`. */
function onWay(m: Mover, time: number) {
  const { way: w } = m;
  const lx = w.bx - w.ax;
  const lz = w.bz - w.az;
  const long = Math.hypot(lx, lz);
  if (long < 0.01) return;
  const ux = lx / long;
  const uz = lz / long;
  let c = (time * w.speed + w.phase * 2 * long - m.lag) % (2 * long);
  if (c < 0) c += 2 * long;
  m.turning = false;
  for (const [k, end] of [
    [0, long],
    [1, c > long ? 2 * long : 0],
  ] as const) {
    const r = m.loops[k];
    const half = r * LOOP;
    const v = c - end;
    if (r < 0.3 || Math.abs(v) >= half) continue;
    const s = k === 0 ? 1 : -1;
    const [along, left, h] = loop(r, v + half);
    const from = k === 0 ? long - half : half;
    const fx = ux * s;
    const fz = uz * s;
    m.x = w.ax + ux * from + fx * along + fz * left;
    m.z = w.az + uz * from + fz * along - fx * left;
    m.dx = fx * Math.cos(h) + fz * Math.sin(h);
    m.dz = fz * Math.cos(h) - fx * Math.sin(h);
    m.turning = true;
    return;
  }
  const s = c < long ? 1 : -1;
  const along = c < long ? c : 2 * long - c;
  m.x = w.ax + ux * along;
  m.z = w.az + uz * along;
  m.dx = ux * s;
  m.dz = uz * s;
}

export function mover(way: Way, radius: number, time: number): Mover {
  const r = widest(way, radius);
  const m: Mover = {
    way,
    x: way.ax,
    z: way.az,
    yaw: 0,
    pace: way.speed,
    lag: 0,
    side: 0,
    left: 2.4,
    right: 2.4,
    loops: [r, r],
    turning: false,
    known: 0,
    dx: 0,
    dz: 1,
    drift: 0,
    held: false,
    beside: false,
  };
  onWay(m, time);
  m.yaw = Math.atan2(m.dx, m.dz);
  return m;
}

type Spot = {
  x: number;
  z: number;
  dx: number;
  dz: number;
  turning: boolean;
};

type Reach = Pick<Way, "fore" | "aft" | "r">;

/** How near two stand, side to side. */
function apart(a: Reach, p: Spot, b: Reach, q: Spot) {
  let least = Number.POSITIVE_INFINITY;
  const N = 5;
  for (let i = 0; i <= N; i++) {
    const k = -a.aft + ((a.fore + a.aft) * i) / N;
    const rx = p.x + p.dx * k - q.x;
    const rz = p.z + p.dz * k - q.z;
    const t = Math.max(-b.aft, Math.min(b.fore, rx * q.dx + rz * q.dz));
    least = Math.min(least, Math.hypot(rx - q.dx * t, rz - q.dz * t));
  }
  return least - a.r - b.r;
}
const facing = (m: Mover): Spot => ({
  x: m.x,
  z: m.z,
  dx: Math.sin(m.yaw),
  dz: Math.cos(m.yaw),
  turning: m.turning,
});
export const between = (a: Mover, b: Mover) =>
  apart(a.way, facing(a), b.way, facing(b));

/** Looking ahead: so many looks, so many seconds apart. */
const LOOKS = 18;
const EVERY = 0.6;

/** Where it will be if nothing stops it, loops and all. */
function ahead(m: Mover, time: number): Spot[] {
  const out = [facing(m)];
  const at = { ...m };
  for (let k = 1; k < LOOKS; k++) {
    onWay(at, time + k * EVERY);
    out.push({
      x: at.x - at.dz * m.side,
      z: at.z + at.dx * m.side,
      dx: at.dx,
      dz: at.dz,
      turning: at.turning,
    });
  }
  return out;
}

/**
 * Whether they would touch, one or both going on. Two on one road, face to
 * face or one behind the other, pass: that is not counted.
 */
function meets(
  a: Mover,
  p: Spot[],
  b: Mover,
  q: Spot[],
  goA: boolean,
  goB: boolean,
) {
  // Too close already: then only closer still is worse.
  const enough = Math.min(0.35, apart(a.way, p[0], b.way, q[0]) - 0.05);
  for (let k = 1; k < LOOKS; k++) {
    const u = p[goA ? k : 0];
    const v = q[goB ? k : 0];
    if ((u.x - v.x) ** 2 + (u.z - v.z) ** 2 > 144) continue;
    if (!u.turning && !v.turning && Math.abs(u.dx * v.dx + u.dz * v.dz) > 0.6)
      continue;
    if (apart(a.way, u, b.way, v) < enough) return true;
  }
  return false;
}

/** A horse in its way, as `apart` wants it. */
type Horse = {
  x: number;
  z: number;
  yaw: number;
  fore: number;
  aft: number;
  r: number;
};

export function makeTraffic() {
  /** For two that have to do with each other: which side a has taken, or who
   * waits. */
  const pairs = new Map<
    string,
    { side: number; waits: number; seen: number }
  >();
  let frame = 0;

  return {
    /** All of them, one step on. `ids` tell them apart from frame to frame. */
    step(
      all: readonly Mover[],
      ids: readonly number[],
      time: number,
      dt: number,
      horses: readonly Horse[] = [],
    ) {
      frame++;
      const want = all.map(() => 0);
      const looks: (Spot[] | undefined)[] = [];
      const look = (i: number) => {
        looks[i] ??= ahead(all[i], time);
        return looks[i];
      };
      for (const m of all) {
        m.held = false;
        m.beside = false;
      }
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const [p, q] = ids[i] < ids[j] ? [i, j] : [j, i];
          const a = all[p];
          const b = all[q];
          const rx = b.x - a.x;
          const rz = b.z - a.z;
          const reach = a.way.fore + b.way.fore + a.way.r + b.way.r + SEEN;
          if (rx * rx + rz * rz > reach * reach) continue;
          const key = `${ids[p]}:${ids[q]}`;
          const known = pairs.get(key);
          const pair = known ?? { side: 0, waits: 0, seen: frame };
          const same = a.dx * b.dx + a.dz * b.dz;
          const pass = () => {
            const along = rx * a.dx + rz * a.dz;
            const across = -rx * a.dz + rz * a.dx;
            const round = a.way.r + b.way.r;
            let gap: number;
            let closing: number;
            if (same < 0) {
              closing = along > 0 ? a.pace + b.pace : -1;
              gap =
                along > 0
                  ? along - a.way.fore - b.way.fore - round
                  : -along - a.way.aft - b.way.aft - round;
            } else if (along > 0) {
              closing = a.pace - b.pace;
              gap = along - a.way.fore - b.way.aft - round;
            } else {
              closing = b.pace - a.pace;
              gap = -along - b.way.fore - a.way.aft - round;
            }
            if (gap > SEEN || (gap > 0.3 && closing < 0.02)) return;
            if (Math.abs(across) > round + ROOM + 0.6 && !pair.side) return;
            // Each to its right; or the slower to the right, the other round.
            if (!pair.side)
              pair.side =
                Math.abs(across) > 0.5
                  ? across > 0
                    ? -1
                    : 1
                  : same < 0 || a.way.speed <= b.way.speed
                    ? 1
                    : -1;
            pair.seen = frame;
            if (!known) pairs.set(key, pair);
            a.beside = true;
            b.beside = true;
            const short = round + ROOM + across * pair.side;
            if (short <= 0) return;
            // b's share, in its own terms of left and right.
            const turned = -pair.side * Math.sign(same);
            const roomA = pair.side > 0 ? a.right - a.side : a.left + a.side;
            const roomB = turned > 0 ? b.right - b.side : b.left + b.side;
            // Whoever stands waiting cannot bear aside.
            const share =
              a.pace < 0.25 && b.pace >= 0.25
                ? 0
                : b.pace < 0.25 && a.pace >= 0.25
                  ? 1
                  : roomA < 0.05 && roomB > 0.05
                    ? 0
                    : roomB < 0.05 && roomA > 0.05
                      ? 1
                      : 0.5;
            const soon = Math.max(0, gap) / Math.max(closing, 0.05) - 1.5;
            const go = short / Math.max(0.5, soon);
            want[p] += pair.side * go * share;
            want[q] += turned * go * (1 - share);
          };
          if (!a.turning && !b.turning && Math.abs(same) > 0.6) pass();
          // Across each other's way, or one of them turning: one waits.
          const pa = look(p);
          const pb = look(q);
          if (!pair.waits && !meets(a, pa, b, pb, true, true)) continue;
          if (pair.waits && !meets(a, pa, b, pb, true, true)) {
            pair.waits = 0;
            continue;
          }
          const aStays = a.lag < PATIENCE && !meets(a, pa, b, pb, false, true);
          const bStays = b.lag < PATIENCE && !meets(a, pa, b, pb, true, false);
          let who = pair.waits;
          if (!who)
            who =
              a.turning !== b.turning
                ? a.turning
                  ? 2
                  : 1
                : // The one who is further from where they cross.
                  rx * a.dx + rz * a.dz > -(rx * b.dx + rz * b.dz)
                  ? 1
                  : 2;
          if (who === 1 ? !aStays : !bStays) {
            if (who === 1 ? bStays : aStays) who = 3 - who;
            else continue;
          }
          pair.waits = who;
          pair.seen = frame;
          if (!known) pairs.set(key, pair);
          (who === 1 ? a : b).held = true;
        }
      // And for a horse that has nowhere to go but there.
      for (const h of horses)
        for (let i = 0; i < all.length; i++) {
          const m = all[i];
          if (m.held || m.known < 0.4) continue;
          const reach = m.way.fore + h.fore + m.way.r + h.r + 2.5;
          if ((h.x - m.x) ** 2 + (h.z - m.z) ** 2 > reach * reach) continue;
          const at = {
            x: h.x,
            z: h.z,
            dx: Math.sin(h.yaw),
            dz: Math.cos(h.yaw),
            turning: false,
          };
          const now = apart(m.way, facing(m), h, at);
          for (const k of [1, 2]) {
            const p = look(i)[k];
            const off = m.drift * k * EVERY;
            const then = apart(
              m.way,
              { ...p, x: p.x - p.dz * off, z: p.z + p.dx * off },
              h,
              at,
            );
            if (then < 0.2 && then < now - 0.02) m.held = true;
          }
        }
      if (frame % 30 === 0)
        for (const [k, p] of pairs) if (frame - p.seen > 60) pairs.delete(k);

      all.forEach((m, i) => {
        m.known += dt;
        const speed = m.way.speed;
        // Draws up and moves off again, not all at once.
        const aim = m.held ? 0 : speed + (m.lag > 0.05 ? HASTE : 0);
        const by = 1.1 * dt;
        m.pace += Math.max(-by, Math.min(by, aim - m.pace));
        m.lag = Math.max(0, m.lag + (speed - m.pace) * dt);
        if (m.lag === 0 && !m.held) m.pace = Math.min(m.pace, speed);
        // Aside, only as it goes on; and back when there is room again.
        let go = want[i];
        if (!m.beside || m.turning)
          go = Math.max(-0.3, Math.min(0.3, -m.side * 1.2));
        const quick = m.known < 0.4 ? 30 : BEAR * Math.min(1, m.pace / speed);
        go = Math.max(-quick, Math.min(quick, go));
        m.drift += (go - m.drift) * Math.min(1, dt * (m.known < 0.4 ? 60 : 3));
        m.side += m.drift * dt;
        const kept = Math.max(-m.left, Math.min(m.right, m.side));
        m.side += Math.max(-0.5 * dt, Math.min(0.5 * dt, kept - m.side));
        onWay(m, time);
        m.x -= m.dz * m.side;
        m.z += m.dx * m.side;
        // It faces the way it really goes.
        const lean = m.known < 0.4 ? 0 : m.drift;
        const f = Math.max(m.pace, 0.4);
        const to = Math.atan2(m.dx * f - m.dz * lean, m.dz * f + m.dx * lean);
        const off = Math.atan2(Math.sin(to - m.yaw), Math.cos(to - m.yaw));
        const most = m.known < 0.4 ? 9 : TURN * dt;
        m.yaw += Math.max(-most, Math.min(most, off));
      });
    },
    clear() {
      pairs.clear();
    },
  };
}
