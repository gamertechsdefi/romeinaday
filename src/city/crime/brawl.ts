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
import { STREET_BLOW } from "./rules";
import { CRIME, hitThem, kitNow } from "./state";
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
  mode: "fight" | "flee" | "back" | "dead";
  /** Seconds in this mode. */
  t: number;
  /** Until the next blow; and counts the blows, for the figure to play. */
  cool: number;
  blows: number;
  /** Until a blow begun lands, or -1. */
  lands: number;
  brave: boolean;
};

/** By their number in the crowd. */
export const FOES = new Map<number, Foe>();

/** The dead lie this long; then the street is one person emptier for a while. */
export const LIES_S = 20;
const GONE_S = 240;
const ARM = 1.5;

type At = { x: number; z: number; dx: number; dz: number };

/** They have had enough: they turn on the player, or run. */
export function provoke(i: number, a: Agent, at: At, hour: number) {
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
    };
    FOES.set(i, f);
  }
  if (f.mode === "dead") return f;
  f.mode = f.brave ? "fight" : "flee";
  f.t = 0;
  return f;
}

/** The player's blow. True if it killed them. */
export function strike(f: Foe) {
  f.health = Math.max(0, Math.round(f.health - blowOf(kitNow()) * STREET_BLOW));
  hitThem(f.name, f.health);
  if (f.health > 0) return false;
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
    if (f.mode === "dead") {
      if (f.t > GONE_S) FOES.delete(i);
      continue;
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
