/**
 * A player's own fight, as numbers. The other man's blows follow from the
 * bout's number; the player's are a list of what they pressed and when. From
 * those two the whole fight can be worked out, so the browser shows it as it
 * goes and the game server, sent the list at the end, judges it again.
 *
 * Watch him: he draws back his arm, and strikes. Raise the shield in time and
 * he is open for a moment; strike then. Struck at any other time, his shield
 * is there, unless it has been kicked aside, or beaten down by heavy blows.
 * So a bout can be won by waiting for him, or by going at him. Nobody is
 * killed: whoever is beaten raises a finger and is let go.
 */
import { dice, type Fighter, type Kind } from "./show";

/** Seconds in: the first blow, and when the umpire ends it. */
const FIRST = 5.5;
export const OPENS = 3;
export const TIME = 100;
/** A raised shield stays up at least so long, and at most, for the arm tires;
 * and it is down for a moment before it goes up again, seconds. */
export const SHIELD_S = 0.85;
const SHIELD_MOST = 3;
const SHIELD_REST = 0.3;
/** A stroke lands so long after it is made; the next may follow after; and
 * there is no shield while it is being made. What it counts for. */
export const LANDS = 0.32;
export const STROKES = {
  strike: { lands: LANDS, gap: 0.75, bare: 0.55, counts: 1 },
  heavy: { lands: 0.5, gap: 1.1, bare: 0.75, counts: 2 },
  kick: { lands: 0.3, gap: 0.6, bare: 0.5, counts: 1 },
} as const;
export type Stroke = keyof typeof STROKES;
/** His shield kicked aside, or beaten down by a second heavy blow so soon
 * after the first; and he looks out for the next kick so long, seconds. */
const WEARS = 7;
const WARY = 6;
/** He draws back so long before a blow lands. */
export const DRAWS = 1;
/** Nobody presses more often than this in a whole bout. */
const MOST = 400;

export type Press = {
  k: Stroke | "guard" | "lower" | "away";
  t: number;
};
export type Blow = {
  at: number;
  /** Drawn back, and held: the real one follows. */
  feint: boolean;
  /** How long he is open if it fails. */
  open: number;
};
export type Fight = {
  id: number;
  level: number;
  foe: Fighter;
  blows: Blow[];
  /** Hits to win. */
  to: number;
};

const KINDS: Kind[] = ["thraex", "murmillo", "secutor"];
const NAMES = [
  "Celadus",
  "Urbicus",
  "Generosus",
  "Kalendio",
  "Pugnax",
  "Rutuba",
  "Columbus",
  "Triumphus",
  "Hilarus",
];
/** The trainer at the school: a retired fighter, with a wooden sword. */
export const TRAINER = "Danaos the trainer";

/** Level 0 is practice at the school; the arena begins at 1, up to 5. */
export function fightOf(id: number, level: number): Fight {
  const roll = dice(id * 8 + level);
  const blows: Blow[] = [];
  const hard = Math.min(5, level);
  let at = FIRST;
  while (at < TIME) {
    const feint = hard > 1 && roll() < 0.08 * hard;
    blows.push({ at, feint, open: 1.35 - 0.1 * hard });
    at += feint ? 0.95 : 3.3 - 0.22 * hard + roll() * (1.5 - 0.15 * hard);
  }
  return {
    id,
    level,
    foe: {
      name: level ? NAMES[Math.floor(roll() * NAMES.length)] : TRAINER,
      kind: level ? KINDS[Math.floor(roll() * KINDS.length)] : "murmillo",
      skin: Math.floor(roll() * 5),
    },
    blows,
    to: level ? 6 : 3,
  };
}

export type Struck = {
  t: number;
  by: "me" | "him";
  /** "opened": no wound, but his shield is out of the way. */
  result: "hit" | "blocked" | "away" | "opened";
  /** What it counted for, if it hit. */
  counts: number;
};
export type Score = {
  mine: number;
  his: number;
  struck: Struck[];
  /** When it ended, if it has. */
  over: number | null;
  won: boolean;
  /** He is open between these moments, if his last blow failed. */
  open: [number, number] | null;
};

/** Times are sent to the millisecond. */
const HAIR = 0.002;

/** When the player's shield is up, and until when, as far as is known. */
export function shields(log: readonly Press[]) {
  const all: { from: number; to: number }[] = [];
  let held = false;
  for (const p of log) {
    const last = all.at(-1);
    if (p.k === "lower") {
      if (held && last)
        last.to = Math.min(last.to, Math.max(p.t, last.from + SHIELD_S));
      held = false;
    } else if (p.k === "guard") {
      if (last && p.t < last.to + SHIELD_REST - HAIR) continue;
      all.push({ from: p.t, to: p.t + SHIELD_MOST });
      held = true;
    }
  }
  return all;
}
/** Whether a shield could go up at `t`. */
export function canRaise(log: readonly Press[], t: number) {
  const last = shields(log).at(-1);
  return !last || t >= last.to + SHIELD_REST;
}

const isStroke = (k: Press["k"]): k is Stroke => Object.hasOwn(STROKES, k);

/** The fight so far, `now` seconds in, from all that was pressed. */
export function judge(f: Fight, log: readonly Press[], now: number): Score {
  const strikes: { k: Stroke; t: number }[] = [];
  const away: number[] = [];
  const known = log.filter((p) => p.t >= OPENS && p.t <= now);
  for (const { k, t } of known) {
    if (isStroke(k)) {
      const last = strikes.at(-1);
      if (!last || t - last.t >= STROKES[last.k].gap - HAIR)
        strikes.push({ k, t });
    } else if (k === "away") away.push(t);
  }
  const guards = shields(known);
  const hard = Math.min(5, f.level);
  const s: Score = {
    mine: 0,
    his: 0,
    struck: [],
    over: null,
    won: false,
    open: null,
  };
  let next = 0;
  let kicked = -WARY * 2;
  let beaten = -WEARS * 2;
  /** Strokes landing before `until`, against how he stands. */
  const land = (until: number) => {
    while (next < strikes.length && s.over === null) {
      const { k } = strikes[next];
      const { lands, counts } = STROKES[k];
      const t = strikes[next].t + lands;
      if (t >= until || t > now) return;
      next++;
      const hit = !!s.open && t >= s.open[0] && t <= s.open[1];
      let result: Struck["result"] = hit ? "hit" : "blocked";
      if (hit) {
        s.mine += counts;
        // Once for each opening.
        s.open = null;
      } else if (k === "kick") {
        // Not twice running: he is ready for the next.
        if (t - kicked > WARY + 0.6 * hard) result = "opened";
        kicked = t;
      } else if (k === "heavy") {
        if (t - beaten < WEARS) {
          result = "opened";
          beaten = -WEARS * 2;
        } else beaten = t;
      }
      if (result === "opened") s.open = [t, t + 1.35 - 0.07 * hard];
      s.struck.push({ t, by: "me", result, counts: hit ? counts : 0 });
      if (s.mine >= f.to) {
        s.over = t;
        s.won = true;
      }
    }
  };
  for (const b of f.blows) {
    land(b.at);
    if (s.over !== null || b.at > now) break;
    if (b.feint) continue;
    s.open = null;
    const dodged = away.some((t) => Math.abs(t - b.at) < 0.12);
    const bare = strikes.some(
      ({ k, t }) => t > b.at - STROKES[k].bare && t <= b.at,
    );
    const up = guards.some((g) => g.from <= b.at && b.at <= g.to);
    const result = dodged ? "away" : up && !bare ? "blocked" : "hit";
    s.struck.push({
      t: b.at,
      by: "him",
      result,
      counts: Number(result === "hit"),
    });
    if (result !== "hit") {
      s.open = [b.at, b.at + (dodged ? 0.55 : 1) * b.open + LANDS];
    } else if (++s.his >= f.to) {
      s.over = b.at;
      break;
    }
  }
  land(Number.POSITIVE_INFINITY);
  if (s.over === null && now >= TIME) {
    s.over = TIME;
    s.won = s.mine > s.his;
  }
  return s;
}

/** How each is sent, by its place here. */
const KEYS = ["strike", "guard", "away", "heavy", "kick", "lower"] as const;

/** What a browser says was pressed, if it can be believed at all. */
export function readLog(raw: unknown): Press[] | null {
  if (!Array.isArray(raw) || raw.length > MOST) return null;
  const log: Press[] = [];
  let last = 0;
  for (const e of raw) {
    if (!Array.isArray(e) || e.length !== 2) return null;
    const [k, t] = e;
    const kind = KEYS[k];
    if (!kind || typeof t !== "number" || !(t >= last - 0.2 && t <= TIME + 1))
      return null;
    last = Math.max(last, t);
    log.push({ k: kind, t });
  }
  return log.sort((a, b) => a.t - b.t);
}
export const packLog = (log: readonly Press[]): [number, number][] =>
  log.map((p) => [KEYS.indexOf(p.k), Math.round(p.t * 1000) / 1000]);

/** Fights won so far, as the level of the next. */
export const levelFor = (won: number) => 1 + Math.min(4, Math.floor(won / 2));
/** What a win in the arena brings, and how many are paid for in a day. */
export const purseFor = (level: number) => 6 + 2 * level;
export const PAID_WINS = 3;
