/**
 * Passers-by who have been struck, or felt a hand in their purse: most turn
 * and hit back, some run for it, and any of them can be killed. The crowd is
 * each device's own, so this is too; what it does to a life (health, heat,
 * money) is told to the server. No three.js.
 */
import { lifeActions } from "../life/store";
import type { Agent } from "../people/agents";
import { identify } from "../people/identity";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { blowOf } from "./kit";
import { HEAT, STREET_BLOW } from "./rules";
import { CRIME, hitThem, killing, kitNow, wrong } from "./state";
import { hurtVisitor } from "./visitor";

export type Foe = {
  name: string;
  /** 0..100. */
  health: number;
  x: number;
  z: number;
  /** Which way they face. */
  dx: number;
  dz: number;
  speed: number;
  mode: "fight" | "flee" | "back" | "down" | "dead";
  /** Seconds in this mode. */
  t: number;
  /** Until the next blow; and counts the blows, for the figure to play. */
  cool: number;
  blows: number;
  /** Until a blow begun lands, or -1. */
  lands: number;
  brave: boolean;
  /** Thrown: how fast over the ground, and up; and how high they are. */
  kx: number;
  kz: number;
  vy: number;
  h: number;
  /** Knocked down for so many seconds, and what they do after it. */
  stays: number;
  after: "fight" | "flee" | "back";
  /** Their purse is gone already. */
  robbed: boolean;
  /** Fallen on their face, not their back. */
  prone: boolean;
};

/** By their number in the crowd. */
export const FOES = new Map<number, Foe>();

/** The dead lie this long; then the street is one person emptier for a while. */
export const LIES_S = 20;
const GONE_S = 240;
const ARM = 1.5;
/** Getting up again takes this much of the time they are down, seconds. */
const RISING = 0.7;

type At = { x: number; z: number; dx: number; dz: number };

/** Lying in the street, for now or for good. */
export const floored = (f: Foe) =>
  f.mode === "dead" || (f.mode === "down" && f.t < f.stays - RISING);

/** Someone of the crowd, off their walk from here on. */
function foeOf(i: number, a: Agent, at: At, hour: number) {
  let f = FOES.get(i);
  if (!f) {
    const x = Math.sin(a.seed * 91.7 + 3.1) * 43758.5453;
    f = {
      name: identify(a, hour).name,
      health: 100,
      x: at.x,
      z: at.z,
      dx: at.dx,
      dz: at.dz,
      speed: 0,
      mode: "fight",
      t: 0,
      cool: 0.7,
      blows: 0,
      lands: -1,
      brave: x - Math.floor(x) < 0.7,
      kx: 0,
      kz: 0,
      vy: 0,
      h: 0,
      stays: 0,
      after: "back",
      robbed: false,
      prone: false,
    };
    FOES.set(i, f);
  }
  return f;
}

/** They have had enough: they turn on the player, or run. */
export function provoke(i: number, a: Agent, at: At, hour: number) {
  const f = foeOf(i, a, at, hour);
  if (f.mode === "dead") return f;
  if (f.mode === "down") {
    f.after = f.brave ? "fight" : "flee";
    return f;
  }
  f.mode = f.brave ? "fight" : "flee";
  f.t = 0;
  return f;
}

/** They run for a few seconds, from what they have just seen. */
export function scare(i: number, a: Agent, at: At, hour: number) {
  if (FOES.has(i)) return;
  const f = foeOf(i, a, at, hour);
  f.mode = "flee";
  f.t = 20;
}

/** Off their feet: thrown along (nx, nz) at `speed`. */
function thrown(f: Foe, nx: number, nz: number, speed: number) {
  f.prone = f.dx * nx + f.dz * nz > 0;
  f.kx = nx * speed * 0.6;
  f.kz = nz * speed * 0.6;
  f.vy = Math.min(3.2, speed * 0.34);
  f.t = 0;
  f.speed = 0;
  f.lands = -1;
  if (f.mode === "dead") return;
  f.mode = "down";
  f.stays = 1.6 + Math.random() + speed * 0.12;
}

/** Bowled over by someone running, or by a balloon: no harm done. */
export function tumble(
  i: number,
  a: Agent,
  at: At,
  hour: number,
  push: { nx: number; nz: number; speed: number },
) {
  const f = foeOf(i, a, at, hour);
  if (f.mode === "dead") return;
  f.after = "back";
  thrown(f, push.nx, push.nz, push.speed);
}

/** What a horse at this speed does to whoever it runs down: a trot bruises,
 * two gallops kill. */
export const trampling = (speed: number) => Math.round((speed - 1.5) * 7);
/** Faster than this it is no accident, and the watch will say so. */
const RECKLESS = 6;

/** The watch's view of someone ridden down. */
export function rodeDown(speed: number, dead: boolean) {
  if (!dead && speed < RECKLESS) return;
  CRIME.at = Date.now();
  if (lifeActions.brawl(dead ? "ramkill" : "ram")) return;
  if (dead) killing();
  else wrong(HEAT.struck);
}

/** Ridden down by the player. */
export function trample(
  i: number,
  a: Agent,
  at: At,
  hour: number,
  push: { nx: number; nz: number; speed: number },
) {
  const f = foeOf(i, a, at, hour);
  if (f.mode === "dead") return;
  f.health = Math.max(0, f.health - trampling(push.speed));
  hitThem(f.name, f.health);
  const dead = f.health === 0;
  if (dead) f.mode = "dead";
  f.after = f.brave && Math.random() < 0.5 ? "fight" : "flee";
  thrown(f, push.nx, push.nz, push.speed);
  // Long enough to get down and come back for their purse.
  f.stays += 4;
  rodeDown(push.speed, dead);
}

/** Along the ground, or over it, until they lie still; walls stop them. */
function slide(f: Foe, walk: Walk, dt: number) {
  if (f.h > 0 || f.vy > 0) {
    f.vy -= 9.81 * dt;
    f.h = Math.max(0, f.h + f.vy * dt);
    if (f.h === 0) f.vy = 0;
  }
  const v = Math.hypot(f.kx, f.kz);
  if (v < 0.05) return;
  const y = walk.floor(f.x, PLAYER.y, f.z, 3, 6) ?? PLAYER.y;
  const ux = f.kx / v;
  const uz = f.kz / v;
  const room =
    walk.clearance(f.x, y + 0.6, f.z, ux, 0, uz, v * dt + 0.45) - 0.4;
  const by = Math.max(0, Math.min(v * dt, room));
  f.x += ux * by;
  f.z += uz * by;
  const left = by < v * dt - 1e-4 ? 0 : Math.exp(-dt * (f.h > 0 ? 0.4 : 5));
  f.kx *= left;
  f.kz *= left;
}

/** The player's blow. True if it killed them. */
export function strike(f: Foe) {
  f.health = Math.max(0, Math.round(f.health - blowOf(kitNow()) * STREET_BLOW));
  hitThem(f.name, f.health);
  // It drives them back a little.
  const d = Math.hypot(f.x - PLAYER.x, f.z - PLAYER.z) || 1;
  f.kx = ((f.x - PLAYER.x) / d) * 1.8;
  f.kz = ((f.z - PLAYER.z) / d) * 1.8;
  if (f.health > 0) return false;
  // Whoever kills them takes it there and then.
  f.robbed = true;
  f.mode = "dead";
  f.t = 0;
  f.speed = 0;
  f.lands = -1;
  return true;
}

/** One frame. `out` is where the crowd has them, to go back to. */
export function brawl(
  walk: Walk,
  dt: number,
  out: (i: number) => At | null,
  peace: boolean,
) {
  for (const [i, f] of FOES) {
    f.t += dt;
    slide(f, walk, dt);
    if (f.mode === "dead") {
      if (f.t > GONE_S) FOES.delete(i);
      continue;
    }
    if (f.mode === "down") {
      if (f.t < f.stays) continue;
      f.mode = peace ? "back" : f.after;
      f.t = 0;
      f.cool = 0.5;
    }
    let tx = PLAYER.x - f.x;
    let tz = PLAYER.z - f.z;
    let d = Math.hypot(tx, tz);
    if (d > 45) {
      FOES.delete(i);
      continue;
    }
    if (f.mode !== "back" && (peace || d > 24 || f.t > 25)) {
      f.mode = "back";
      f.t = 0;
      f.lands = -1;
    }
    let pace = 0;
    if (f.mode === "fight") {
      pace = d > ARM - 0.3 ? 3.7 : 0;
      f.cool -= dt;
      if (f.lands < 0 && d < ARM && f.cool <= 0) {
        f.blows++;
        f.cool = 1.5;
        f.lands = 0.22;
      } else if (f.lands >= 0) {
        f.lands -= dt;
        pace = 0;
        if (f.lands < 0 && d < ARM + 0.5) {
          if (!lifeActions.brawl("hurt")) hurtVisitor(f.name);
          CRIME.task = null;
        }
      }
    } else if (f.mode === "flee") {
      tx = -tx;
      tz = -tz;
      pace = d < 18 ? 4 : 0;
    } else {
      const home = out(i);
      if (!home || f.t > 60) {
        FOES.delete(i);
        continue;
      }
      tx = home.x - f.x;
      tz = home.z - f.z;
      d = Math.hypot(tx, tz);
      if (d < 0.4) {
        FOES.delete(i);
        continue;
      }
      pace = Math.min(2.4, 1.2 + d);
    }
    const want = Math.atan2(tx, tz);
    let go = want;
    if (pace > 0) {
      const y = PLAYER.y;
      const ground = walk.floor(f.x, y, f.z, 3, 6) ?? y;
      const open = (a: number) =>
        walk.clearance(
          f.x,
          ground + 0.95,
          f.z,
          Math.sin(a),
          0,
          Math.cos(a),
          0.9,
        ) > 0.8;
      const way = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9].find((o) =>
        open(want + o),
      );
      if (way === undefined) pace = 0;
      else go = want + way;
    }
    f.speed += (pace - f.speed) * Math.min(1, dt * 8);
    f.dx = Math.sin(go);
    f.dz = Math.cos(go);
    if (pace > 0) {
      f.x += f.dx * f.speed * dt;
      f.z += f.dz * f.speed * dt;
    }
  }
}
