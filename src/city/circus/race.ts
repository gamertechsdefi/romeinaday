/**
 * The chariot races in the Circus Maximus, as numbers: one after another all
 * day, four teams of four horses, driven by the computer. As with the fights
 * (arena/show.ts) everything follows from the world's clock, so every browser
 * runs the same race with nothing sent by the server. Pure functions, no
 * three.js; positions in the circus's own frame (landmarks/circusPlan.ts).
 *
 * They run three laps, not the seven of a full race, to keep it short. A
 * chariot sometimes loses a wheel; its driver always walks away.
 */
import { dice } from "../arena/show";
import {
  SECONDS_PER_DAY,
  SECONDS_PER_HOUR,
  type WorldTime,
} from "../life/clock";
import { EMPEROR } from "../names";
import { FIRST_HOUR } from "../world/sun";
import { FINISH_X } from "./place";

export const LAPS = 3;
/** Real seconds from one race's start to the next. */
export const RACE = 238;
/** The gates open. */
export const OFF = 12;

/** Turning points, and the radius laps are measured at. */
export const WEST = -195;
export const EAST = 175;
export const MID = 15;
export const STRAIGHT = EAST - WEST;
export const BEND = Math.PI * MID;
export const LAP = 2 * STRAIGHT + 2 * BEND;
/** From the first turning post: the gates, and the finish. */
export const START = -90;
export const FINISH = LAPS * LAP + FINISH_X - WEST;

/** Full gallop, metres per second, and how soon it is reached. */
export const PACE = 14.5;
const PULL = 3;
/** Seconds from the gates to the finish, for a team level with the pace. */
const RUN = (FINISH - START) / PACE + PULL;
const KNOTS = 10;

/** Lanes: the inmost, the room a team needs, and the outer wall's side. */
const INNER = 10;
const ROOM = 4.6;
const OUTER = 34;

/** Teams in the order of FACTIONS (people/identity.ts). */
export const TEAMS = [
  { name: "Greens", color: "#4f7a3a" },
  { name: "Blues", color: "#3f5f95" },
  { name: "Reds", color: "#a63a2a" },
  { name: "Whites", color: "#eeeae0" },
] as const;

/** Drivers known from their monuments and from Martial. */
const DRIVERS = [
  "Scorpus",
  "Diocles",
  "Thallus",
  "Polynices",
  "Musclosus",
  "Epaphroditus",
  "Eutyches",
  "Fuscus",
  "Teres",
  "Calpurnianus",
  "Hierax",
  "Avilius",
];

export type Race = {
  id: number;
  /** By team. */
  drivers: string[];
  /** Who holds the inside when two are side by side: lowest first. */
  rank: number[];
  /** Metres ahead of the pace, at even times through the race. */
  gaps: number[][];
  /** The team that breaks a wheel, and when; if any does. */
  wreck: { team: number; at: number } | null;
  /** Teams in the order they finish (a wrecked one is not in it). */
  order: number[];
  /** When each crosses the line. */
  home: number[];
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};

function shuffled(roll: () => number) {
  const a = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Metres from the first turning post for a team that never tires. */
function running(r: Race, i: number, t: number) {
  const u = Math.max(0, t - OFF);
  const pace = START + PACE * (u - PULL * (1 - Math.exp(-u / PULL)));
  const k = Math.min(KNOTS, (u / RUN) * KNOTS);
  const a = Math.min(KNOTS - 1, Math.floor(k));
  const g = r.gaps[i];
  return pace + g[a] + (g[a + 1] - g[a]) * ease(k - a);
}

/** The same, as it really goes: with the wreck, and easing up once home. */
export function runAt(r: Race, i: number, t: number) {
  if (r.wreck?.team === i && t > r.wreck.at) {
    const w = t - r.wreck.at;
    return running(r, i, r.wreck.at) + PACE * 1.5 * (1 - Math.exp(-w / 1.5));
  }
  const w = t - r.home[i];
  if (w <= 0) return running(r, i, t);
  return FINISH + 6 * w + (PACE - 6) * 5 * (1 - Math.exp(-w / 5));
}

let made: Race | null = null;
export function raceOf(id: number): Race {
  if (made?.id === id) return made;
  const roll = dice(id + 5000);
  const names = [...DRIVERS];
  const drivers = TEAMS.map(
    () => names.splice(Math.floor(roll() * names.length), 1)[0],
  );
  const finish = shuffled(roll);
  let behind = 0;
  const last = [0, 0, 0, 0];
  finish.forEach((team, k) => {
    // The first two close, the others strung out.
    if (k > 0) behind += k === 1 ? 1.5 + roll() * 6 : 4 + roll() * 11;
    last[team] = -behind;
  });
  const gaps = TEAMS.map((_, i) => [
    0,
    ...Array.from({ length: KNOTS - 2 }, () => -16 + roll() * 28),
    // Into the last lap's end they bunch up.
    last[i] * 0.6 + (roll() - 0.5) * 12,
    last[i],
  ]);
  const race: Race = {
    id,
    drivers,
    rank: shuffled(roll),
    gaps,
    wreck: null,
    order: finish,
    home: [9e9, 9e9, 9e9, 9e9],
  };
  // One race in three, a wheel goes: on the near straight, before the stands.
  if (roll() < 0.36) {
    const team = finish[1 + Math.floor(roll() * 3)];
    const lap = 1 + Math.floor(roll() * 2);
    const where = lap * LAP + FINISH_X - WEST - 70 + roll() * 60;
    let at = OFF;
    while (running(race, team, at) < where) at += 0.1;
    race.wreck = { team, at };
    // It drifts to the outer wall, so it must be the outermost already.
    const was = race.rank[team];
    race.rank = race.rank.map((r) => (r > was ? r - 1 : r));
    race.rank[team] = 3;
    race.order = finish.filter((i) => i !== team);
  }
  for (const i of race.order) {
    let at = OFF + RUN - 5;
    while (running(race, i, at) < FINISH) at += 0.02;
    race.home[i] = at;
  }
  made = race;
  return race;
}

/**
 * The same teams racing against a player, who drives team `mine`: no wheel
 * breaks, and the three keep to themselves, for the player's team starts from
 * the outermost gate and gives way to nobody.
 */
let field: { id: number; mine: number; race: Race } | null = null;
export function raceAgainst(id: number, mine: number): Race {
  if (field?.id === id && field.mine === mine) return field.race;
  const of = raceOf(id);
  const was = of.rank[mine];
  // Strung out more than in the show, so that each place is there to be won.
  const roll = dice(id + 9000);
  const last = [0, 0, 0, 0];
  let ahead = 58 * roll();
  for (const i of of.order.length === 4 ? of.order : [0, 1, 2, 3]) {
    if (i === mine) continue;
    last[i] = ahead;
    ahead -= 35 + 45 * roll();
  }
  const race: Race = {
    ...of,
    rank: of.rank.map((r, i) => (i === mine ? 3 : r > was ? r - 1 : r)),
    gaps: of.gaps.map((g, i) =>
      g.map((_, k) => {
        if (i === mine) return -300;
        const on = k / KNOTS;
        const loose = k === 0 || k === KNOTS ? 0 : (roll() - 0.5) * 26;
        return last[i] * on + loose;
      }),
    ),
    wreck: null,
    order: [],
    home: [9e9, 9e9, 9e9, 9e9],
  };
  for (let i = 0; i < 4; i++) {
    if (i === mine) continue;
    let at = OFF + RUN - 5;
    while (running(race, i, at) < FINISH) at += 0.02;
    race.home[i] = at;
    race.order.push(i);
  }
  race.order.sort((a, b) => race.home[a] - race.home[b]);
  field = { id, mine, race };
  return race;
}

/** The race on now, and how far into it, seconds. There is always one. */
export function raceNow({ day, hour }: WorldTime) {
  const s = day * SECONDS_PER_DAY + (hour - FIRST_HOUR) * SECONDS_PER_HOUR;
  const id = Math.floor(s / RACE);
  return { race: raceOf(id), t: s - id * RACE };
}

/** The point `s` metres on, `r` metres out from the line of the barrier. */
export function onTrack(s: number, r: number): [number, number] {
  if (s < 0) return [WEST + s, r];
  let u = s % LAP;
  if (u < STRAIGHT) return [WEST + u, r];
  u -= STRAIGHT;
  if (u < BEND) return [EAST + r * Math.sin(u / MID), r * Math.cos(u / MID)];
  u -= BEND;
  if (u < STRAIGHT) return [EAST - u, -r];
  u -= STRAIGHT;
  return [WEST - r * Math.sin(u / MID), -r * Math.cos(u / MID)];
}

/**
 * How far out a team runs: as near the barrier as the teams beside it allow,
 * those with a better claim to the inside being placed first.
 */
function laneOf(race: Race, i: number, t: number, s: number): number {
  let r = INNER;
  for (let j = 0; j < 4; j++) {
    if (race.rank[j] >= race.rank[i]) continue;
    const other = runAt(race, j, t);
    const beside = 1 - ease((Math.abs(other - s) - 8) / 14);
    if (beside === 0) continue;
    const past = laneOf(race, j, t, other) + ROOM;
    r = Math.max(r, INNER + (past - INNER) * beside);
  }
  // Out of the gates, spread across the track's width.
  const gate = 9 + race.rank[i] * 7.5;
  r = gate + (r - gate) * ease((s - START) / 80);
  if (race.wreck?.team === i)
    r += (OUTER - r) * ease((t - race.wreck.at) / 2.6);
  return r;
}

export type Pose = { x: number; z: number; yaw: number; speed: number };

export function teamAt(race: Race, i: number, t: number): Pose {
  const at = (when: number) => {
    const s = runAt(race, i, when);
    return { s, p: onTrack(s, laneOf(race, i, when, s)) };
  };
  const h = 0.08;
  const { s, p } = at(t);
  const [ax, az] = at(t - h).p;
  const [bx, bz] = at(t + h).p;
  const vx = (bx - ax) / (2 * h);
  const vz = (bz - az) / (2 * h);
  // Along the track when hardly moving, along the motion otherwise.
  const [cx, cz] = onTrack(s - 0.5, INNER);
  const [dx, dz] = onTrack(s + 0.5, INNER);
  return {
    x: p[0],
    z: p[1],
    yaw: Math.atan2(vx + (dx - cx), vz + (dz - cz)),
    speed: Math.hypot(vx, vz),
  };
}

/** Teams from first to last, at a moment; a wrecked one after the others. */
export function standing(race: Race, t: number) {
  const out = (i: number) => race.wreck?.team === i && t > race.wreck.at;
  return [0, 1, 2, 3].sort(
    (a, b) =>
      Number(out(a)) - Number(out(b)) ||
      // Once home, by when they crossed.
      (t > race.home[a] && t > race.home[b]
        ? race.home[a] - race.home[b]
        : runAt(race, b, t) - runAt(race, a, t)),
  );
}

/** The lap a team is on, 1 to LAPS, by the metres run. */
export const lapOf = (s: number) =>
  Math.min(LAPS, Math.max(1, Math.floor(s / LAP) + 1));

/** The lap the leader is on. */
export function lapAt(race: Race, t: number) {
  return lapOf(runAt(race, standing(race, t)[0], t));
}

/** What to look at from close by: the leaders; after, the winner. */
export function raceFocus(race: Race, t: number) {
  const first = standing(race, t)[0];
  const a = teamAt(race, first, t);
  const w = race.wreck;
  // Never jump from team to team as the lead changes: weigh all four by how
  // near the front they are.
  const lead = runAt(race, first, t);
  let x = 0;
  let z = 0;
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    if (w?.team === i && t > w.at) continue;
    const p = teamAt(race, i, t);
    const k = Math.exp(-(lead - runAt(race, i, t)) / 5);
    // The middle of horses and car together, not the axle.
    x += (p.x + Math.sin(p.yaw) * 1.8) * k;
    z += (p.z + Math.cos(p.yaw) * 1.8) * k;
    sum += k;
  }
  const done = ease((t - race.home[race.order[0]] - 1) / 2);
  x = x / sum + (a.x - x / sum) * done;
  z = z / sum + (a.z - z / sum) * done;
  return { x, z };
}

export type Moment = {
  at: number;
  kind: "lead" | "wreck" | "lap" | "last" | "home";
  team: number;
};

let told: { id: number; moments: Moment[] } | null = null;
/** What happens in a race, in order: worked out once for each. */
export function momentsOf(race: Race): Moment[] {
  if (told?.id === race.id) return told.moments;
  const m: Moment[] = [];
  const end = race.home[race.order[0]];
  let lead = -1;
  let since = 0;
  let lap = 1;
  for (let t = OFF + 8; t < end; t += 0.25) {
    const first = standing(race, t)[0];
    if (first === lead) since += 0.25;
    else {
      lead = first;
      since = 0;
    }
    // A lead held for a second is a lead.
    const was = m.findLast((x) => x.kind === "lead");
    if (since === 1 && was?.team !== lead)
      m.push({ at: t, kind: "lead", team: lead });
    const now = lapAt(race, t);
    if (now !== lap) {
      lap = now;
      m.push({ at: t, kind: "lap", team: lead });
    }
  }
  // Out of the last bend, with the finish in sight.
  let t = end;
  while (runAt(race, race.order[0], t) > FINISH - 235) t -= 0.1;
  m.push({ at: t, kind: "last", team: standing(race, t)[0] });
  if (race.wreck)
    m.push({ at: race.wreck.at, kind: "wreck", team: race.wreck.team });
  m.push({ at: end, kind: "home", team: race.order[0] });
  m.sort((a, b) => a.at - b.at);
  told = { id: race.id, moments: m };
  return m;
}

/** How loud the stands are, 0..1. */
export function raceRoar(race: Race, t: number) {
  const end = race.home[race.order[0]];
  let roar = t < OFF ? 0.2 : 0.22;
  roar = Math.max(roar, t < OFF ? 0 : 0.8 * Math.exp(-(t - OFF) / 4));
  // The last straight builds to the line.
  roar = Math.max(roar, t < end ? 1 - (end - t) / 16 : Math.exp((end - t) / 7));
  for (const m of momentsOf(race)) {
    if (t < m.at) break;
    if (m.kind === "lead" || m.kind === "wreck")
      roar = Math.max(roar, 0.75 * Math.exp((m.at - t) / 2.5));
  }
  return clamp01(roar);
}

/** What is going on, in words: a heading, and a line under it. */
export function raceCaption(race: Race, t: number): [string, string] {
  const who = (i: number) => `${race.drivers[i]} for the ${TEAMS[i].name}`;
  if (t < OFF)
    return [
      "CHARIOT RACE",
      `At the gates, waiting for ${EMPEROR} to drop the cloth`,
    ];
  const end = race.home[race.order[0]];
  if (t >= end)
    return ["THE RACE IS WON", `${who(race.order[0])} takes the palm`];
  const head = `CHARIOT RACE · LAP ${lapAt(race, t)} OF ${LAPS}`;
  const w = race.wreck;
  if (w && t >= w.at && t < w.at + 5)
    return [head, `A wheel is gone! ${who(w.team)} is out, but on his feet`];
  if (t < OFF + 8) return [head, "They're off, and racing for the inside"];
  const [a, b] = standing(race, t);
  const gap = runAt(race, a, t) - runAt(race, b, t);
  return [
    head,
    gap < 4
      ? `${race.drivers[a]} and ${race.drivers[b]}, side by side`
      : `${who(a)} leads, ${race.drivers[b]} behind`,
  ];
}
