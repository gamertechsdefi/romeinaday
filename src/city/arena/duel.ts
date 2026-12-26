/**
 * A player's own bout as it goes: what they have pressed, how it stands, and
 * where the other man is, who comes after them over the sand. Plain fields
 * for the frame loop; what the screen shows is in play/state.ts.
 */
import { dodging, HANDS, type MoveId } from "../crime/moves";
import { bleed } from "../fx/blood";
import {
  type Blow,
  canRaise,
  DRAWS,
  type Fight,
  judge,
  LANDS,
  OPENS,
  type Press,
  type Score,
  STROKES,
  type Struck,
  shields,
  TIME,
} from "./bout";
import { RING, type RingId } from "./ring";
import type { Pose } from "./show";

export const DUEL = {
  ring: null as RingId | null,
  fight: null as Fight | null,
  /** When it began, performance time, ms. */
  from: 0,
  log: [] as Press[],
  score: null as Score | null,
  /** The shield is wanted: pressed just now, or kept down. */
  guard: false,
  held: false,
  /** When the last stroke was made, by the clock the body goes by, ms; what
   * it was; and when one last fell short, seconds into it. */
  struckAt: 0,
  move: "quick" as MoveId,
  short: -9,
  /** As far as the blows have been looked at, seconds; and how many of those
   * struck have been shown. */
  to: 0,
  told: 0,
  /** The other man, in the ring's own frame. */
  foe: { x: 4, z: 0, yaw: -Math.PI / 2, speed: 0 },
};

/** They stand this far apart, close to for a blow, and out of its reach. */
const APART = 1.95;
const LUNGE = 1.5;
const REACH = 2.75;

export function beginDuel(ring: RingId, fight: Fight) {
  Object.assign(DUEL, {
    ring,
    fight,
    from: performance.now(),
    log: [],
    score: null,
    guard: false,
    held: false,
    struckAt: 0,
    short: -9,
    to: 0,
    told: 0,
    foe: { x: 5, z: 0, yaw: -Math.PI / 2, speed: 0 },
  });
}
export function endDuel() {
  DUEL.ring = null;
  DUEL.fight = null;
  DUEL.score = null;
  DUEL.log = [];
}

/** Seconds into it. */
export const duelTime = () => (performance.now() - DUEL.from) / 1000;

const press = (k: Press["k"], t: number) =>
  // Rounded as it will be sent, so that the server reckons the same.
  DUEL.log.push({ k, t: Math.round(t * 1000) / 1000 });

/** The blow that is on its way, or has just landed. */
export function blowNear(f: Fight, t: number): Blow | null {
  return f.blows.find((b) => t < b.at + 0.4 && t > b.at - DRAWS) ?? null;
}

/** One frame, with the player at (x, z) in the world. */
export function duelStep(x: number, z: number, dt: number) {
  const { fight, ring, foe } = DUEL;
  if (!fight || !ring) return;
  const t = duelTime();
  const me = RING[ring].toLocal(x, z);
  const live = !DUEL.score || DUEL.score.over === null;
  const dx = me.x - foe.x;
  const dz = me.z - foe.z;
  const d = Math.hypot(dx, dz) || 1;
  const near = blowNear(fight, t);
  // Out of his reach as it lands, or springing clear of it: a miss.
  if (live && (d > REACH || dodging()))
    for (const b of fight.blows)
      if (!b.feint && b.at > DUEL.to && b.at <= t) press("away", b.at);
  DUEL.to = t;
  if (live && t > OPENS) {
    if (HANDS.move && Date.now() >= DUEL.struckAt + gapOf(DUEL.move) * 1000) {
      const kind = HANDS.move === "quick" ? "strike" : HANDS.move;
      DUEL.struckAt = Date.now();
      DUEL.move = HANDS.move;
      // From too far off it only cuts the air.
      if (d > REACH + 0.15) DUEL.short = t;
      else press(kind, t);
    }
    const wants = DUEL.guard || DUEL.held;
    if (wants && canRaise(DUEL.log, t)) press("guard", t);
    if (!DUEL.held && DUEL.log.findLast(isShield)?.k === "guard")
      press("lower", t);
  }
  DUEL.guard = false;
  DUEL.score = judge(fight, DUEL.log, Math.min(TIME, t));
  for (const w of DUEL.score.struck.slice(DUEL.told)) shows(w, me, d);
  DUEL.told = DUEL.score.struck.length;

  const s = DUEL.score;
  const swings = !!near && Math.abs(t - near.at) < 0.35;
  const last = s.struck.at(-1);
  const hurt = last?.by === "me" && last.result === "hit" && t - last.t < 0.5;
  const want =
    s.over !== null ? 2.4 : t < OPENS ? 3 : hurt ? 2.5 : swings ? LUNGE : APART;
  const most = (swings ? 3.4 : 2.1 + 0.18 * fight.level) * dt;
  const by = Math.max(-most, Math.min(most, (d - want) * Math.min(1, dt * 6)));
  foe.x += (dx / d) * by;
  foe.z += (dz / d) * by;
  // His back to the wall, he goes no further.
  RING[ring].hold(foe, 1.1);
  foe.speed = dt > 0 ? by / dt : 0;
  const yaw = Math.atan2(dx, dz);
  foe.yaw +=
    Math.atan2(Math.sin(yaw - foe.yaw), Math.cos(yaw - foe.yaw)) *
    (1 - Math.exp(-dt * 8));
}

const gapOf = (move: MoveId) => STROKES[move === "quick" ? "strike" : move].gap;
const isShield = (p: Press) => p.k === "guard" || p.k === "lower";

/** A blow that has just landed: what is seen of it. */
function shows(w: Struck, me: { x: number; z: number }, d: number) {
  const { ring, foe } = DUEL;
  if (!ring || w.result !== "hit") return;
  const r = RING[ring];
  const mine = w.by === "me";
  const to = mine ? foe : me;
  const s = (mine ? 1 : -1) / d;
  const a = r.toWorld(0, 0);
  const b = r.toWorld((foe.x - me.x) * s, (foe.z - me.z) * s);
  const nx = b.x - a.x;
  const nz = b.z - a.z;
  const at = r.toWorld(to.x, to.z);
  // The school's swords are of wood.
  const much = (ring === "school" ? 0.35 : 0.8) * (w.counts > 1 ? 1.5 : 1);
  bleed(at.x - nx * 0.16, r.y + 1.2, at.z - nz * 0.16, nx, nz, much, r.y);
  if (mine) return;
  HANDS.px += nx * 2.4;
  HANDS.pz += nz * 2.4;
}

const bump = (u: number) => (u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u) ** 2);
const ease = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};

/** How the other man holds himself: his arm goes back before each blow. */
export function foePose(): Pose {
  const { fight, foe, score } = DUEL;
  const t = duelTime();
  const over = score?.over ?? null;
  const lost = over !== null && !!score?.won;
  const after = over === null ? 0 : t - over;
  const near = fight && over === null ? blowNear(fight, t) : null;
  const to = near ? t - near.at : null;
  const last = score?.struck.at(-1);
  const struck =
    last?.by === "me" && last.result === "hit" ? bump((t - last.t) / 0.7) : 0;
  const parried =
    last?.by === "me" && last.result === "blocked"
      ? bump((t - last.t + 0.2) / 0.7)
      : 0;
  const open =
    !!score?.open && t >= score.open[0] && t <= score.open[1] ? 1 : 0;
  return {
    x: foe.x,
    z: foe.z,
    yaw: foe.yaw,
    speed: foe.speed,
    // Drawn back slowly, then through; a feint stops short.
    stroke:
      to === null
        ? null
        : near?.feint
          ? Math.min(0.25, to + DRAWS)
          : to < -0.45
            ? Math.min(0.2, (to + DRAWS) * 0.4)
            : to + 0.6,
    guard: open ? 0 : Math.max(parried, to !== null && to < 0 ? 0.1 : 0.45),
    kneel: lost ? ease((after - 0.3) / 0.8) : 0,
    raise: lost
      ? ease((after - 1.3) / 0.6)
      : after > 0
        ? ease((after - 0.8) / 0.6)
        : 0,
    struck: struck * 1.4 + open * 0.25,
    armed: !lost || after < 0.3,
  };
}

/** The player's shield, 0..1. */
export function shieldNow() {
  const t = duelTime();
  // The same that is judged by: up on the screen is up.
  const up = shields(DUEL.log).at(-1);
  if (!up) return 0;
  return t < up.to ? ease((t - up.from) / 0.12) : 1 - ease((t - up.to) / 0.25);
}

/** What a trainer would call out. */
export function cue(): "guard" | "strike" | "near" | null {
  const { fight, score } = DUEL;
  if (!fight || !score || score.over !== null) return null;
  const t = duelTime();
  if (t - DUEL.short < 0.9) return "near";
  if (score.open && t >= score.open[0] && t < score.open[1] - LANDS)
    return "strike";
  const near = blowNear(fight, t);
  return near && t < near.at && t > near.at - 0.8 ? "guard" : null;
}
