/**
 * People making way for one another. Everyone in the crowd goes to and fro
 * along a line of their own (people/motion.ts), with no thought of the rest,
 * and many share a street. Near the player each is let stray a little from
 * their line: to the right of whoever comes towards them, round whoever is
 * slower or stands there, and apart when too close; and drifts back to it
 * after. The lines themselves stay as they are, so the crowd is still in the
 * same places as it is drawn from the sky. Plain sums, no three.js.
 */

/** Making way fades out between these distances from the player, metres. */
export const MINDED = 48;
const FADE = 10;
/** As far as anyone strays from their line, metres. */
const STRAY = 0.95;
/** Two people's middles are kept this far apart. */
const APART = 0.6;
/** How far ahead they look. */
const AHEAD = 2.6;
/** Sideways, metres per second. */
const STEP = 1.25;
const CELL = AHEAD;
/** For a cart or a litter: how far aside, how soon seen, and how fast. */
const WIDE = 1.8;
const WARNED = 4.5;
const HURRY = 1.7;
/** How far behind their line anyone falls who waits for one to go by, and how
 * fast they make it up again. */
const WAIT = 12;
const CATCH = 0.7;

/** Something long that comes down the street and stops for no one. */
type Cart = {
  x: number;
  z: number;
  dx: number;
  dz: number;
  pace: number;
  fore: number;
  aft: number;
  r: number;
};

type One = {
  /** Where their line has them, and which way it goes. */
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  pace: number;
  /** How far they have strayed, and how fast they are straying. */
  ox: number;
  oz: number;
  vx: number;
  vz: number;
  /** Which side they have chosen to pass on, and for how much longer. */
  side: number;
  keep: number;
  /** Which side of a cart they have gone to; and how far they may stray,
   * which is further for a cart. */
  bank: number;
  reach: number;
  /** Standing at the edge until a cart has gone by. */
  wait: boolean;
  /** Room before a wall, that way. */
  room: number;
  /** 1 near the player, 0 where no one minds. */
  mind: number;
  /** Not to be moved: seated, fighting, a horse. */
  fixed: boolean;
  r: number;
  seen: number;
};

export function makeJostle() {
  const all = new Map<number, One>();
  const now: One[] = [];
  const carts: Cart[] = [];
  const cells = new Map<number, One[]>();
  let frame = 0;

  const cellOf = (x: number, z: number) =>
    Math.floor(x / CELL) * 100_000 + Math.floor(z / CELL);

  const put = (o: One) => {
    now.push(o);
    const k = cellOf(o.x + o.ox, o.z + o.oz);
    const list = cells.get(k);
    if (list) list.push(o);
    else cells.set(k, [o]);
  };

  return {
    begin() {
      frame++;
      now.length = 0;
      carts.length = 0;
      cells.clear();
    },

    /** One of the crowd, on their line, `d` metres from the player. */
    add(
      i: number,
      p: { x: number; z: number; dx: number; dz: number },
      y: number,
      pace: number,
      d: number,
      fixed: boolean,
    ) {
      let o = all.get(i);
      if (!o) {
        o = {
          x: 0,
          y: 0,
          z: 0,
          dx: 0,
          dz: 1,
          pace: 0,
          ox: 0,
          oz: 0,
          vx: 0,
          vz: 0,
          side: 0,
          keep: 0,
          bank: 0,
          reach: STRAY,
          wait: false,
          room: WIDE,
          mind: 0,
          fixed,
          r: APART / 2,
          seen: 0,
        };
        all.set(i, o);
      }
      o.x = p.x;
      o.y = y;
      o.z = p.z;
      o.dx = p.dx;
      o.dz = p.dz;
      o.pace = pace;
      o.fixed = fixed;
      o.mind = Math.max(0, Math.min(1, (MINDED - d) / FADE));
      o.seen = frame;
      if (fixed) {
        o.ox = 0;
        o.oz = 0;
        o.vx = 0;
        o.vz = 0;
      }
      put(o);
    },

    /** A cart or a litter, on its way. */
    cart(c: Cart) {
      carts.push(c);
    },

    /** Something else in their way: a horse, a watchman. */
    obstacle(x: number, z: number, r: number) {
      put({
        x,
        y: 0,
        z,
        dx: 0,
        dz: 1,
        pace: 0,
        ox: 0,
        oz: 0,
        vx: 0,
        vz: 0,
        side: 0,
        keep: 0,
        bank: 0,
        reach: 0,
        wait: false,
        room: 0,
        mind: 0,
        fixed: true,
        r,
        seen: frame,
      });
    },

    /**
     * One frame. `wall` says how far it is clear from a place along (ux, uz),
     * up to `far`; it is asked for a few at a time.
     */
    step(
      dt: number,
      wall: (
        x: number,
        y: number,
        z: number,
        ux: number,
        uz: number,
        far: number,
      ) => number,
    ) {
      now.forEach((o, n) => {
        if (o.fixed || o.mind <= 0) {
          o.ox = 0;
          o.oz = 0;
          return;
        }
        const x = o.x + o.ox;
        const z = o.z + o.oz;
        let ux = 0;
        let uz = 0;
        o.keep -= dt;
        if (o.keep <= 0) o.side = 0;
        // To their right, facing the way they go.
        const sx = -o.dz;
        const sz = o.dx;
        const ci = Math.floor(x / CELL);
        const cj = Math.floor(z / CELL);
        for (let i = ci - 1; i <= ci + 1; i++)
          for (let j = cj - 1; j <= cj + 1; j++) {
            const list = cells.get(i * 100_000 + j);
            if (!list) continue;
            for (const q of list) {
              if (q === o) continue;
              const rx = q.x + q.ox - x;
              const rz = q.z + q.oz - z;
              const d = Math.hypot(rx, rz);
              const least = o.r + q.r;
              if (d < least) {
                // Too close: apart, the one who walks more than the other.
                const share = o.pace === 0 && q.pace > 0 ? 0.4 : 1;
                const push = ((least - d) / least) * 4 * share;
                if (d > 0.02) {
                  ux -= (rx / d) * push;
                  uz -= (rz / d) * push;
                } else {
                  ux += sx * push;
                  uz += sz * push;
                }
              }
              if (o.pace === 0) continue;
              const ahead = rx * o.dx + rz * o.dz;
              if (ahead <= 0 || ahead > AHEAD) continue;
              const across = rx * sx + rz * sz;
              if (Math.abs(across) > least) continue;
              // Only if they are catching up with them, or meeting.
              const closing = o.pace - q.pace * (q.dx * o.dx + q.dz * o.dz);
              if (closing < 0.12) continue;
              if (!o.side) {
                // Round the nearer side; to the right when it is all one.
                o.side = across > 0.12 ? -1 : 1;
                o.keep = 1;
              }
              const need = least - o.side * -across;
              if (need <= 0) continue;
              const soon = ahead / closing;
              const go =
                Math.min(STEP, need / Math.max(0.35, soon - 0.25)) * o.side;
              ux += sx * go;
              uz += sz * go;
            }
          }
        // Out of the way of a cart: to its side, never along before it.
        let cart = false;
        let waits = false;
        for (const c of carts) {
          const rx = x - c.x;
          const rz = z - c.z;
          const along = rx * c.dx + rz * c.dz;
          const across = rz * c.dx - rx * c.dz;
          const least = c.r + o.r + 0.05;
          // Their own walk, along its way and over it.
          const theirs = o.pace * (o.dx * c.dx + o.dz * c.dz);
          const over = o.pace * (o.dz * c.dx - o.dx * c.dz);
          const inward = over * across < 0 ? Math.abs(over) : 0;
          if (Math.abs(across) > least + 0.25 + inward * 0.6) continue;
          // How far off its ends they are, and how fast that closes.
          const before = along - c.fore - c.r;
          const behind = -along - c.aft - c.r;
          const off = Math.max(before, behind, 0);
          if (off > WARNED) continue;
          const closing = before > behind ? c.pace - theirs : theirs - c.pace;
          if (off > 0.3 && closing < 0.1) continue;
          const soon = off / Math.max(closing, 0.1);
          // Time to get across before it comes.
          if (
            inward > 0.3 &&
            (least + Math.abs(across)) / inward < soon - 0.3 &&
            !o.wait
          )
            continue;
          cart = true;
          // The nearer side of it, and then no changing their mind.
          if (Math.abs(across) > 0.3 || !o.bank) o.bank = across < 0 ? -1 : 1;
          const need = least - across * o.bank;
          const walk = over * o.bank;
          // Whoever would walk into it holds back; that is a wait.
          if (need <= 0 && walk >= -0.05) continue;
          const go =
            need > 0
              ? Math.min(HURRY, need / Math.max(0.25, soon - 0.6))
              : need / 0.3;
          if (walk < -0.3) waits = true;
          // This before all else.
          const side = (-c.dz * ux + c.dx * uz) * o.bank;
          const more = Math.max(0, go - Math.min(0, walk) - side) * o.bank;
          ux += -c.dz * more;
          uz += c.dx * more;
        }
        if (cart) o.reach = waits ? WAIT : Math.max(WIDE, o.reach);
        else {
          o.bank = 0;
          o.reach = Math.max(STRAY, o.reach - 0.4 * dt);
          // Back towards their own line.
          const back = Math.min(
            0.55,
            CATCH / Math.max(0.01, Math.hypot(o.ox, o.oz)),
          );
          ux -= o.ox * back;
          uz -= o.oz * back;
        }
        const fast = Math.hypot(ux, uz);
        const top = waits ? HURRY + 0.6 : cart ? HURRY : STEP;
        if (fast > top) {
          ux *= top / fast;
          uz *= top / fast;
        }
        const k = Math.min(1, dt * 9);
        o.vx += (ux - o.vx) * k;
        o.vz += (uz - o.vz) * k;
        // On the spot, near enough: they stand, and do not tread it.
        const real = Math.hypot(o.dx * o.pace + o.vx, o.dz * o.pace + o.vz);
        o.wait = waits && real < (o.wait ? 0.5 : 0.3);
        // Someone standing does not fidget.
        if (o.pace > 0 || Math.hypot(o.vx, o.vz) > 0.04) {
          o.ox += o.vx * dt;
          o.oz += o.vz * dt;
        }
        const far = Math.hypot(o.ox, o.oz);
        if (far > 0.15 && (frame + n) % 5 === 0)
          o.room =
            wall(o.x, o.y, o.z, o.ox / far, o.oz / far, o.reach + 0.3) - 0.3;
        const most = Math.max(0, Math.min(o.reach * o.mind, o.room));
        if (far > most) {
          // Back out of it, without a jump.
          const to = Math.max(most, far - 2.5 * dt) / far;
          o.ox *= to;
          o.oz *= to;
          // No way through on this side.
          if (o.room < STRAY - 0.05 && o.side) {
            o.side = -o.side;
            o.keep = 1;
          }
        } else if (far <= 0.15) o.room = WAIT;
      });
      if (frame % 120 === 0)
        for (const [i, o] of all) if (frame - o.seen > 60) all.delete(i);
    },

    /** Moves a place on someone's line to where they are, and turns them. */
    stray(
      i: number,
      p: { x: number; z: number; dx: number; dz: number; moving: boolean },
    ) {
      const o = all.get(i);
      if (!o || o.seen !== frame) return;
      p.x += o.ox;
      p.z += o.oz;
      if (!p.moving) return;
      if (o.wait) {
        p.moving = false;
        return;
      }
      const x = p.dx * o.pace + o.vx * 0.8;
      const z = p.dz * o.pace + o.vz * 0.8;
      const l = Math.hypot(x, z);
      if (l > 0.2) {
        p.dx = x / l;
        p.dz = z / l;
      }
    },

    clear() {
      all.clear();
    },

    carts: () => carts,
    /** For tests: everyone minded, on their lines and where they are. */
    list: () =>
      now.map((o) => ({
        x: o.x,
        z: o.z,
        ox: o.ox,
        oz: o.oz,
        pace: o.pace,
        mind: o.mind,
        fixed: o.fixed,
      })),
  };
}
