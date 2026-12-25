/**
 * Not walking through one another. The city is collided with as triangles
 * (physics.ts); whoever and whatever moves about in it is not in there, but
 * says here, each frame it is drawn, where it stands: people as rounds,
 * horses and carts as rounds drawn out along their length. The walker's
 * steps are then turned aside before physics.ts takes them, so that nothing
 * found here can push anyone into a wall. Plain sums, no three.js.
 */

export type Body = {
  x: number;
  y: number;
  z: number;
  /** Half as wide as it is. */
  r: number;
  /** How far it reaches before and behind its middle, and which way it faces. */
  fore: number;
  aft: number;
  yaw: number;
  /**
   * What it does to someone it runs into: pushes them aside, or nothing; and
   * whether it can be squeezed past in the end, so no one can shut a door.
   */
  pushes: boolean;
  soft: boolean;
};

/** Half a person's width, in a crowd. */
export const GIRTH = 0.27;
/** How long one leans on someone to squeeze by, seconds. */
const SQUEEZE_S = 1.6;
/** As fast as one is pushed aside, metres per second. */
const SHOVE = 1.6;
/** Heads this much above or below the feet are on another floor. */
const TALL = 1.7;

const bodies = new Map<string, Body & { tick: number }>();
let tick = 0;

/** Whom the walker leans on: how long, and which way (from the walker). */
export const TOUCH = { key: "", t: 0, nx: 0, nz: 0 };
/** Whoever is being squeezed past. */
let past = "";

/** Someone or something is here in this frame. Say it again in the next. */
export function stands(
  key: string,
  x: number,
  y: number,
  z: number,
  more?: Partial<Omit<Body, "x" | "y" | "z">>,
) {
  let b = bodies.get(key);
  if (!b) {
    b = {
      x,
      y,
      z,
      r: GIRTH,
      fore: 0,
      aft: 0,
      yaw: 0,
      pushes: true,
      soft: false,
      tick,
    };
    bodies.set(key, b);
  }
  b.x = x;
  b.y = y;
  b.z = z;
  b.tick = tick;
  if (more) Object.assign(b, more);
}

export function forgetBodies() {
  bodies.clear();
  TOUCH.key = "";
  TOUCH.t = 0;
  past = "";
}

/** A horse, by its middle. */
export const HORSE_BODY = { r: 0.36, fore: 0.95, aft: 0.8 };

type Mover = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  riding: boolean;
  /** Busy with something: not to be pushed out of place. */
  still: boolean;
  /** Their own horse's key, which carries them. */
  own?: string;
};

type Meeting = {
  key: string;
  b: Body;
  nx: number;
  nz: number;
  gap: number;
};
const met: Meeting[] = [];
const FEET = [0];
const HOOVES = [-0.7, 0, 0.85];

/**
 * The walker wants to go at (vx, vz): what is left of that with everyone who
 * is in the way, sliding along them; and what they add by pushing.
 */
export function meet(me: Mover, vx: number, vz: number, dt: number) {
  tick++;
  const out = { vx, vz };
  met.length = 0;
  const step = Math.hypot(vx, vz) * dt;
  const sin = Math.sin(me.yaw);
  const cos = Math.cos(me.yaw);
  const mine = me.riding ? HORSE_BODY.r : GIRTH;
  let still = past !== "";
  for (const [key, b] of bodies) {
    // Not heard of since the last frame or two: gone.
    if (tick - b.tick > 3) {
      bodies.delete(key);
      continue;
    }
    if (key === me.own) continue;
    const reach = b.r + Math.max(b.fore, b.aft) + 1.6 + step;
    if (Math.abs(b.x - me.x) > reach || Math.abs(b.z - me.z) > reach) continue;
    if (me.y > b.y + TALL || b.y > me.y + TALL + Number(me.riding)) continue;
    const bs = Math.sin(b.yaw);
    const bc = Math.cos(b.yaw);
    for (const off of me.riding ? HOOVES : FEET) {
      const x = me.x + sin * off;
      const z = me.z + cos * off;
      const along = Math.max(
        -b.aft,
        Math.min(b.fore, (x - b.x) * bs + (z - b.z) * bc),
      );
      let nx = b.x + bs * along - x;
      let nz = b.z + bc * along - z;
      const d = Math.hypot(nx, nz);
      if (d > 1e-3) {
        nx /= d;
        nz /= d;
      } else {
        // On the very same spot: out to the side.
        nx = bc;
        nz = -bs;
      }
      const gap = d - b.r - mine;
      if (key === past && gap < 0.12) still = false;
      if (gap < step + 0.05) met.push({ key, b, nx, nz, gap });
    }
  }
  if (still) past = "";

  /** How fast one may still go towards it. */
  const room = (m: Meeting) => (m.gap > 0 ? m.gap / dt : 0);
  let most = 0;
  let by: Meeting | null = null;
  for (let pass = 0; pass < 4; pass++)
    for (const m of met) {
      if (m.key === past) continue;
      const over = out.vx * m.nx + out.vz * m.nz - room(m);
      if (over <= 0) continue;
      out.vx -= m.nx * over;
      out.vz -= m.nz * over;
      if (over > most) {
        most = over;
        by = m;
      }
    }
  // Wedged between two of them: no further.
  if (
    met.some(
      (m) => m.key !== past && out.vx * m.nx + out.vz * m.nz - room(m) > 0.08,
    )
  ) {
    out.vx = 0;
    out.vz = 0;
  }

  // Leaning on someone, and getting nowhere much by it.
  const want = Math.hypot(vx, vz);
  if (by && want > 0.3 && Math.hypot(out.vx, out.vz) < want * 0.5) {
    TOUCH.t = TOUCH.key === by.key ? TOUCH.t + dt : dt;
    TOUCH.key = by.key;
    TOUCH.nx = by.nx;
    TOUCH.nz = by.nz;
    if (by.b.soft && TOUCH.t > SQUEEZE_S) {
      past = by.key;
      TOUCH.t = 0;
    }
  } else {
    TOUCH.t = Math.max(0, TOUCH.t - dt * 2);
    if (TOUCH.t === 0) TOUCH.key = "";
  }

  if (!me.still)
    for (const m of met) {
      if (m.gap >= -0.01 || !m.b.pushes || m.key === past) continue;
      const push = Math.min(SHOVE, -m.gap / dt, -m.gap * 9 + 0.3);
      out.vx -= m.nx * push;
      out.vz -= m.nz * push;
    }
  return out;
}

/** For tests in development. */
export const bodiesNow = () =>
  [...bodies].filter(([, b]) => tick - b.tick <= 3);
