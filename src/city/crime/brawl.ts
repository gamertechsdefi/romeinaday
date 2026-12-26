/**
 * Passers-by who have been struck, or felt a hand in their purse: most turn
 * and hit back, some run for it, and any of them can be killed. The crowd is
 * each device's own, so this is too; what it does to a life (health, heat,
 * money) is told to the server. No three.js.
 */

import { bleed, mark } from "../fx/blood";
import { lifeActions } from "../life/store";
import type { Agent } from "../people/agents";
import { identify } from "../people/identity";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { blowOf } from "./kit";
import { MOVES, type MoveId, meets, REELING, REELS_S } from "./moves";
import { HEAT, STREET_BLOW, TIMES } from "./rules";
import { CRIME, hitThem, killing, kitNow, note, wrong } from "./state";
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
  /** What blow it is; and the arm going back for it, 0..1. */
  move: MoveId;
  wind: number;
  /** On guard for so many seconds yet; or reeling, and open. */
  guard: number;
  reels: number;
  /** Metres until the next drop of blood; and whether they lie in it. */
  drips: number;
  pool: boolean;
};

/** A stranger's blows: how often each, and the seconds until it lands. The
 * heavy one can be seen coming. */
const THEIRS: Record<MoveId, { odds: number; lands: number }> = {
  quick: { odds: 0.6, lands: 0.22 },
  heavy: { odds: 0.25, lands: 0.75 },
  kick: { odds: 0.15, lands: 0.32 },
};
/** Of a heavy one, the arm is on its way for the last of these seconds. */
const SWINGS = 0.26;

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
      move: "quick",
      wind: 0,
      guard: 0,
      reels: 0,
      drips: 0,
      pool: false,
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
  wound(f, push.nx, push.nz, push.speed / 9);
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

/** Struck, they bleed: `much` is 0..1 and over. */
function wound(f: Foe, nx: number, nz: number, much: number) {
  const y = PLAYER.y + (f.mode === "down" ? 0.35 : 1.25);
  bleed(f.x - nx * 0.14, y, f.z - nz * 0.14, nx, nz, much);
}
/** How it bleeds: a blade opens more than a fist or a stick. */
export const cutBy = (move: MoveId) => {
  const { weapon } = kitNow();
  const edge = weapon === "sword" || weapon === "dagger";
  return move === "kick" ? 0.15 : (edge ? 0.8 : 0.35) * MOVES[move].harm;
};

/** The player's blow, at a run or not. True if it killed them. */
export function strike(f: Foe, move: MoveId, rush: boolean) {
  const d = Math.hypot(f.x - PLAYER.x, f.z - PLAYER.z) || 1;
  const nx = (f.x - PLAYER.x) / d;
  const nz = (f.z - PLAYER.z) / d;
  const m = MOVES[move];
  const up = f.mode === "fight" && f.guard > 0 && f.reels <= 0;
  const open = f.reels > 0 ? REELING : 1;
  const plain = blowOf(kitNow()) * STREET_BLOW;
  const harm = plain * (up ? m.guarded : m.harm * open);
  f.health = Math.max(0, Math.round(f.health - harm));
  hitThem(f.name, f.health);
  if (!up || move === "heavy") wound(f, nx, nz, cutBy(move) * (up ? 0.5 : 1));
  // It drives them back.
  f.kx = nx * m.shove;
  f.kz = nz * m.shove;
  if (up && move === "quick")
    note("On their guard: kick it down, or strike harder", 1800);
  if (f.health > 0) {
    if (move !== "quick") {
      // Off their stroke; and off their feet, now and then.
      f.lands = -1;
      f.wind = 0;
      f.guard = 0;
      if (up || move === "kick") f.reels = REELS_S;
      const falls = move === "kick" ? rush : !up && Math.random() < 0.45;
      if (falls && f.mode !== "down") {
        f.after = f.mode === "flee" ? "flee" : f.brave ? "fight" : "flee";
        thrown(f, nx, nz, rush ? 5 : 3.4);
      }
    } else if (!up && f.lands < 0 && Math.random() < 0.4)
      f.guard = 0.9 + Math.random();
    return false;
  }
  // Whoever kills them takes it there and then.
  f.robbed = true;
  f.mode = "dead";
  f.t = 0;
  f.speed = 0;
  f.lands = -1;
  return true;
}

/** A stranger's blow arrives: what the player has done about it. */
function lands(f: Foe) {
  const how = meets(f.move, f, PLAYER);
  if (how === "dodged") return;
  if (how === "parried") {
    f.reels = REELS_S;
    note("Turned aside! Now strike", 1300);
    return;
  }
  CRIME.task = null;
  const heavy = f.move === "heavy";
  const what = how === "guarded" ? "hurtguard" : heavy ? "hurtheavy" : "hurt";
  if (!lifeActions.brawl(what)) hurtVisitor(f.name, TIMES[what]);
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
    f.reels = Math.max(0, f.reels - dt);
    f.guard = f.mode === "fight" ? Math.max(0, f.guard - dt) : 0;
    if (f.mode === "dead") {
      if (!f.pool && f.t > 0.9 && f.t < LIES_S) {
        f.pool = true;
        // Where the breast lies: they fall from their feet.
        const way = f.prone ? 1.1 : -1.1;
        const [x, z] = [f.x + f.dx * way, f.z + f.dz * way];
        const y = walk.floor(x, PLAYER.y, z, 2, 6);
        if (y !== null) mark(x, y, z, 0.42, 5, walk.floor);
      }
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
      if (f.guard > 0) pace = Math.min(pace, 1.2);
      if (f.reels > 0) pace = 0;
      else f.cool -= dt;
      if (f.lands < 0 && d < ARM && f.cool <= 0 && f.guard <= 0) {
        const r = Math.random();
        f.move = r < THEIRS.quick.odds ? "quick" : r < 0.85 ? "heavy" : "kick";
        f.cool = f.move === "heavy" ? 2.2 : 1.5;
        f.lands = THEIRS[f.move].lands;
        if (f.move !== "heavy") f.blows++;
      } else if (f.lands >= 0) {
        const was = f.lands;
        f.lands -= dt;
        pace = 0;
        f.wind = f.move === "heavy" && f.lands > SWINGS ? 1 : 0;
        if (f.move === "heavy" && was > SWINGS && f.lands <= SWINGS) f.blows++;
        if (f.lands < 0 && d < ARM + 0.5) lands(f);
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
    // The badly hurt leave a trail.
    if (f.health < 45) {
      f.drips -= f.speed * dt;
      if (f.drips < 0) {
        f.drips = 0.5 + Math.random();
        const y = walk.floor(f.x, PLAYER.y, f.z, 2, 6);
        if (y !== null) mark(f.x, y, f.z, 0.03 + Math.random() * 0.03);
      }
    }
    f.dx = Math.sin(go);
    f.dz = Math.cos(go);
    if (pace > 0) {
      f.x += f.dx * f.speed * dt;
      f.z += f.dz * f.speed * dt;
    }
  }
}
