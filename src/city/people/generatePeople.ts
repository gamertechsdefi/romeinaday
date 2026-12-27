/**
 * The crowd: where each person walks and when, generated deterministically
 * from the city plan.
 *
 * - Streets: the lanes between the generated blocks run along the edges of
 *   the district grid, so walkers keep to those lines, busiest at the centre.
 * - Roads: travellers, farmers and couriers on the consular roads, over the
 *   bridges and out past the walls; carts too, once the tenth hour allows.
 * - Places: the Forum and the Sacred Way in the morning, the bath gardens in
 *   the afternoon, the Circus stands and the Colosseum on days of games, bread
 *   queues at the dole steps at dawn, porters at the Emporium's quay.
 */

import { Color } from "three";
import { HORREA, ROADS } from "../data/city";
import {
  FOOTPRINTS,
  type Footprint,
  insideFootprint,
} from "../data/footprints";
import { TIBER_WIDTH } from "../data/layout";
import { CELL } from "../districts/generateDistricts";
import { circusRow } from "../landmarks/circusPlan";
import { PALI as LUDUS_PALI, SAND as LUDUS_SAND } from "../landmarks/ludusPlan";
import { hashCell, mulberry32, type Pt, toWorld } from "../lib/geo";
import { stallPlaces } from "../life/places";
import type { TradeId } from "../trade/wares";
import {
  groundAt,
  hilliness,
  riverDistanceAt,
  smoothstep,
} from "../world/heightfield";
import { distanceToWall, insideWalls } from "../world/wallPath";
import { type Agent, GROUP, type Kind } from "./agents";
import { CLOTH, FACTIONS, type RoleId, roleOf } from "./identity";
import { QUAY, QUAY_INNER, QUAY_OUTER, QUAY_TOP } from "./quay";

/** Bridge decks: must match world/Roads.tsx. */
const DECK = 8 + 0.35;
const WET = TIBER_WIDTH / 2 + 14;
/** First hour carts may enter: the tenth Roman hour, in spring. */
export const TENTH_HOUR = 6 + (9 / 12) * 13.25;

type Rng = () => number;

const scratch = new Color();
function linear(hex: string) {
  scratch.set(hex);
  return [scratch.r, scratch.g, scratch.b] as const;
}
const clothCache = new Map<string, readonly [number, number, number]>();
function clothColor(hex: string) {
  let c = clothCache.get(hex);
  if (!c) {
    c = linear(hex);
    clothCache.set(hex, c);
  }
  return c;
}

function weighted<T extends string>(table: [T, number][], rng: Rng): T {
  let total = 0;
  for (const [, w] of table) total += w;
  let r = rng() * total;
  for (const [v, w] of table) {
    r -= w;
    if (r <= 0) return v;
  }
  return table[0][0];
}

/** Who stands behind each trade's counter. */
const KEEPERS: Record<TradeId, RoleId> = {
  grocer: "greengrocer",
  butcher: "shopkeeper",
  merchant: "shopkeeper",
  spicer: "shopkeeper",
  potter: "shopkeeper",
  draper: "shopkeeper",
  glazier: "shopkeeper",
  smith: "shopkeeper",
  cook: "innkeeper",
  barber: "barber",
  banker: "banker",
};
/** How far behind the customer's place the keeper stands (trade/Markets.tsx). */
const KEEPER_BACK = 1.72;

const footprint = (id: string) =>
  FOOTPRINTS.find((f) => f.id === id) as Footprint;

export function generatePeople() {
  const agents: Agent[] = [];
  const rng = mulberry32(320);

  type Spec = {
    kind?: Kind;
    role: RoleId;
    a: Pt;
    b: Pt;
    speed: number;
    group: number;
    start: number;
    end: number;
    rank?: number;
    /** 0 for those never thinned out on slower devices. */
    lod?: number;
    yMin?: number;
    lift?: number;
    load?: boolean;
    faction?: number;
    tint?: string;
  };

  const add = (s: Spec) => {
    const role = roleOf(s.role);
    const female = rng() < role.female;
    const child = s.role === "child";
    const kind = s.kind ?? "person";
    const tint =
      s.tint ?? CLOTH[role.cloth[Math.floor(rng() * role.cloth.length)]];
    agents.push({
      kind,
      role: s.role,
      seed: agents.length,
      ax: s.a[0],
      az: s.a[1],
      bx: s.b[0],
      bz: s.b[1],
      speed: s.speed,
      phase: rng(),
      size:
        kind !== "person"
          ? 0.95 + rng() * 0.1
          : child
            ? 0.6 + rng() * 0.15
            : (female ? 0.93 : 1) * (0.94 + rng() * 0.1),
      group: s.group,
      start: s.start,
      end: s.end,
      rank: s.rank ?? rng(),
      yMin: s.yMin ?? -1000,
      lift: s.lift ?? 0,
      tint: clothColor(tint),
      // Skin tones from all round the Mediterranean.
      skin: Math.min(5, Math.floor((rng() + rng()) * 3)),
      load: s.load ?? false,
      female,
      lod: Math.min(rng(), s.lod ?? 1),
      faction: s.faction,
    });
  };

  /** Clock hours a person is out: all day, the morning, or the afternoon. */
  const hours = (): [number, number] => {
    const r = rng();
    if (r < 0.45) return [6.4 + rng() * 1.6, 16.5 + rng() * 2.6];
    if (r < 0.75) return [6.4 + rng() * 1.2, 10.5 + rng() * 2.5];
    return [11.5 + rng() * 2.5, 18 + rng() * 1.4];
  };

  /* ------------------------------------------------------------ streets */

  const lineOf = (k: number) => (k + 0.5) * CELL;
  const streetClear = (x: number, z: number) =>
    insideWalls(x, z) &&
    riverDistanceAt(x, z) > WET &&
    distanceToWall(x, z) > 8 &&
    !FOOTPRINTS.some((f) => insideFootprint(f, x, z, 4));
  const edgeClear = (x0: number, z0: number, x1: number, z1: number) => {
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      if (!streetClear(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
    }
    return true;
  };

  type Edge = { k: number; m: number; across: boolean; centre: number };
  const edges: Edge[] = [];
  const valid = new Set<string>();
  const key = (k: number, m: number, across: boolean) =>
    `${k},${m},${across ? 1 : 0}`;
  const span = Math.ceil(3400 / CELL);
  for (let m = -span; m <= span; m++) {
    for (let k = -span; k <= span; k++) {
      const x = lineOf(k);
      const z = lineOf(m);
      if (!insideWalls(x, z) && !insideWalls(x + CELL, z + CELL)) continue;
      const centre = 1 - smoothstep(600, 3000, Math.hypot(x - 250, z + 100));
      for (const across of [false, true]) {
        const x1 = across ? x : x + CELL;
        const z1 = across ? z + CELL : z;
        if (!edgeClear(x, z, x1, z1)) continue;
        valid.add(key(k, m, across));
        edges.push({ k, m, across, centre });
      }
    }
  }

  /** A straight run of street from an edge, extended along valid edges. */
  const run = (e: Edge, extra: number): [Pt, Pt] => {
    let n = 1;
    while (n <= extra) {
      const k = e.across ? e.k : e.k + n;
      const m = e.across ? e.m + n : e.m;
      if (!valid.has(key(k, m, e.across))) break;
      n++;
    }
    const x = lineOf(e.k);
    const z = lineOf(e.m);
    return [[x, z], e.across ? [x, z + n * CELL] : [x + n * CELL, z]];
  };
  /** Shift a run sideways, to one side of the lane. */
  const aside = ([a, b]: [Pt, Pt], by: number): [Pt, Pt] => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    const ox = (-dz / l) * by;
    const oz = (dx / l) * by;
    return [
      [a[0] + ox, a[1] + oz],
      [b[0] + ox, b[1] + oz],
    ];
  };

  const STREET_ROLES: [RoleId, number][] = [
    ["shopkeeper", 10],
    ["servant", 12],
    ["greengrocer", 6],
    ["water", 6],
    ["child", 9],
    ["baker", 4],
    ["fuller", 3],
    ["cobbler", 3],
    ["carpenter", 4],
    ["mason", 4],
    ["barber", 2],
    ["spinner", 5],
    ["midwife", 1],
    ["innkeeper", 3],
    ["teacher", 1],
    ["scribe", 2],
    ["soldier", 2],
    ["vigil", 2],
    ["matron", 2],
  ];

  for (const e of edges) {
    const r = mulberry32(hashCell(e.k, e.m, e.across ? 5 : 6));
    const mean = 0.8 + 2.6 * e.centre;
    const count = Math.floor(mean + r() * 1.2);
    const x = lineOf(e.k);
    const z = lineOf(e.m);
    const hills = hilliness(x, z);
    for (let i = 0; i < count; i++) {
      const role = weighted<RoleId>(
        hills > 0.4
          ? [...STREET_ROLES, ["matron", 4], ["servant", 6]]
          : STREET_ROLES,
        rng,
      );
      const [a, b] = aside(run(e, Math.floor(rng() * 4)), (rng() - 0.5) * 4);
      let [start, end] = hours();
      if (role === "child")
        [start, end] = rng() < 0.5 ? [6.4, 9 + rng()] : [13 + rng() * 2, 18.5];
      if (role === "vigil")
        [start, end] =
          rng() < 0.4 ? [6.4, 7.2 + rng() * 0.6] : [17.6 + rng() * 0.6, 19.5];
      if (role === "baker") [start, end] = [6.4, 9.5 + rng() * 2];
      add({
        role,
        a,
        b,
        speed: role === "child" ? 1.2 + rng() * 0.6 : 0.95 + rng() * 0.5,
        group: GROUP.street,
        start,
        end,
        load: role === "greengrocer" && rng() < 0.5,
      });
    }
  }

  /* ----------------------------------------- the dole steps' bread queues */

  // A few dozen distribution points, spread through the inhabited centre.
  const queues = edges
    .filter((e) => e.centre > 0.25)
    .filter((e) => hashCell(e.k, e.m, e.across ? 21 : 22) % 23 === 0);
  for (const e of queues) {
    const [a, b] = aside(run(e, 0), 2.1);
    const dx = (b[0] - a[0]) / CELL;
    const dz = (b[1] - a[1]) / CELL;
    const length = 22;
    for (let i = 0; i < length; i++) {
      const d = 3 + i * 0.95;
      const at: Pt = [
        a[0] + dx * d + (rng() - 0.5) * 0.3,
        a[1] + dz * d + (rng() - 0.5) * 0.3,
      ];
      add({
        role: "recipient",
        a: at,
        // Facing the head of the line.
        b: [at[0] - dx * 0.1, at[1] - dz * 0.1],
        speed: 0,
        group: GROUP.queue,
        start: 6.4,
        end: 9.8 + rng() * 0.8 - i * 0.04,
        rank: i / length,
      });
    }
  }

  /* ------------------------------------------------- porters and the quay */

  const nearPort = edges.filter(
    (e) =>
      Math.hypot(lineOf(e.k) - HORREA.x, lineOf(e.m) - HORREA.z) <
      HORREA.r + 150,
  );
  for (let i = 0; i < 420 && nearPort.length; i++) {
    const e = nearPort[Math.floor(rng() * nearPort.length)];
    const [a, b] = aside(run(e, Math.floor(rng() * 3)), (rng() - 0.5) * 3);
    add({
      role: "porter",
      a,
      b,
      speed: 0.85 + rng() * 0.3,
      group: GROUP.porters,
      start: 6.4 + rng() * 0.8,
      end: 16.5 + rng() * 1.5,
      load: true,
    });
  }

  const QUAY_ROLES: [RoleId, number][] = [
    ["porter", 12],
    ["measurer", 3],
    ["bargeman", 3],
    ["keeper", 2],
  ];
  for (let i = 0; i < 380 && QUAY.length > 2; i++) {
    const role = weighted(QUAY_ROLES, rng);
    const along = Math.floor(rng() * (QUAY.length - 1));
    const p = QUAY[along];
    const off = QUAY_INNER + 4 + rng() * (QUAY_OUTER - QUAY_INNER - 6);
    const a: Pt = [p.x + p.nx * off, p.z + p.nz * off];
    // Porters shuttle between the barges and the warehouse doors; the
    // others pace the quay.
    const b: Pt =
      role === "porter"
        ? [p.x + p.nx * (QUAY_OUTER + 2), p.z + p.nz * (QUAY_OUTER + 2)]
        : [a[0] + p.tx * (rng() - 0.5) * 30, a[1] + p.tz * (rng() - 0.5) * 30];
    add({
      role,
      a:
        role === "porter"
          ? [p.x + p.nx * (QUAY_INNER + 3), p.z + p.nz * (QUAY_INNER + 3)]
          : a,
      b,
      speed:
        role === "porter"
          ? 0.8 + rng() * 0.3
          : rng() < 0.4
            ? 0
            : 0.5 + rng() * 0.4,
      group: GROUP.quay,
      start: 6.4 + rng() * 0.6,
      end: 17 + rng() * 1.5,
      yMin: QUAY_TOP,
      load: role === "porter",
    });
  }

  /* --------------------------------------------------------- roads, carts */

  type Chunk = {
    a: Pt;
    b: Pt;
    wet: boolean;
    inside: boolean;
    out: number;
    width: number;
  };
  const chunks: Chunk[] = [];
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const [ax, az] = road.points[i];
      const [bx, bz] = road.points[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.ceil(len / 10);
      let from = 0;
      let wet = riverDistanceAt(ax, az) < WET;
      const flush = (to: number) => {
        // Long dry runs are cut into pieces of a little over 100 m.
        const pieces = Math.max(1, Math.round(((to - from) * 10) / 110));
        for (let p = 0; p < pieces; p++) {
          const t0 = (from + ((to - from) * p) / pieces) / n;
          const t1 = (from + ((to - from) * (p + 1)) / pieces) / n;
          const a: Pt = [ax + (bx - ax) * t0, az + (bz - az) * t0];
          const b: Pt = [ax + (bx - ax) * t1, az + (bz - az) * t1];
          const mx = (a[0] + b[0]) / 2;
          const mz = (a[1] + b[1]) / 2;
          if (FOOTPRINTS.some((f) => insideFootprint(f, mx, mz))) continue;
          if (Math.hypot(mx, mz) > 4300) continue;
          const inside = insideWalls(mx, mz);
          chunks.push({
            a,
            b,
            wet,
            inside,
            out: inside ? 0 : distanceToWall(mx, mz),
            width: road.width,
          });
        }
      };
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        const w = riverDistanceAt(ax + (bx - ax) * t, az + (bz - az) * t) < WET;
        if (w !== wet || k === n) {
          flush(k);
          from = k;
          wet = w;
        }
      }
    }
  }

  const ROAD_ROLES: [RoleId, number][] = [
    ["traveller", 40],
    ["farmer", 25],
    ["courier", 4],
    ["servant", 10],
    ["soldier", 5],
    ["greengrocer", 10],
    ["child", 4],
  ];
  for (const c of chunks) {
    const len = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]);
    const busy = c.inside ? 1 : 0.15 + 0.85 * (1 - smoothstep(0, 2600, c.out));
    const people = Math.round((len / 100) * busy * (3 + rng() * 3));
    const carts = Math.round((len / 100) * busy * (0.6 + rng() * 0.8));
    const yMin = c.wet ? DECK : -1000;
    for (let i = 0; i < people; i++) {
      const role = weighted(ROAD_ROLES, rng);
      const side = (rng() < 0.5 ? -1 : 1) * (c.width / 2 - 1 - rng() * 0.8);
      const [a, b] = aside([c.a, c.b], side);
      const [start, end] = hours();
      add({
        role,
        a,
        b,
        speed: 1 + rng() * 0.45,
        group: GROUP.road,
        start,
        end,
        yMin,
        load: role === "farmer" && rng() < 0.6,
      });
    }
    for (let i = 0; i < carts; i++) {
      const [a, b] = aside([c.a, c.b], (rng() - 0.5) * 3);
      const r = rng();
      // Most carts move only by night; building work is excused by day.
      const [start, end] =
        r < 0.12
          ? [6.4 + rng(), 17 + rng() * 2]
          : r < 0.35
            ? [6.4, 6.9 + rng() * 0.6]
            : [TENTH_HOUR + rng() * 0.4, 19.5];
      add({
        kind: "cart",
        role: "carter",
        a,
        b,
        speed: 0.8 + rng() * 0.35,
        group: GROUP.carts,
        start,
        end,
        yMin,
        tint: ["#7a5a3c", "#6b4c33", "#86684a"][Math.floor(rng() * 3)],
      });
    }
  }

  /* ---------------------------------------------------------- litters */

  const forum = footprint("forum");
  const rich = edges.filter(
    (e) =>
      hilliness(lineOf(e.k), lineOf(e.m)) > 0.35 ||
      Math.hypot(lineOf(e.k) - forum.x, lineOf(e.m) - forum.z) < 800,
  );
  for (let i = 0; i < 160 && rich.length; i++) {
    const e = rich[Math.floor(rng() * rich.length)];
    const [a, b] = aside(
      run(e, 1 + Math.floor(rng() * 3)),
      (rng() - 0.5) * 1.5,
    );
    add({
      kind: "litter",
      role: "noble",
      a,
      b,
      speed: 0.8 + rng() * 0.25,
      group: GROUP.litters,
      start: 6.6 + rng() * 1.5,
      end: 12.5 + rng() * 2.5,
      tint: ["#8c3b2e", "#5d6f86", "#b58a3c", "#6b7a50", "#ebe5d6"][
        Math.floor(rng() * 5)
      ],
    });
  }

  /* --------------------------------------------- the Forum and Sacred Way */

  const inFrame = (f: Footprint, u: number, v: number): Pt =>
    toWorld(f.x, f.z, f.rot, u, v);
  const FORUM_ROLES: [RoleId, number][] = [
    ["advocate", 14],
    ["banker", 7],
    ["senator", 4],
    ["idler", 18],
    ["shopkeeper", 6],
    ["servant", 14],
    ["scribe", 6],
    ["soldier", 4],
    ["traveller", 6],
    ["matron", 5],
    ["child", 4],
  ];
  // Its paving is one level slab, though the ground under it dips.
  const square = groundAt(forum.x, forum.z);
  for (let i = 0; i < 520; i++) {
    const role = weighted(FORUM_ROLES, rng);
    const u = -145 + rng() * 100;
    const v = -21 + rng() * 37;
    const still = rng() < 0.3;
    const reach = 3 + rng() * 14;
    const ang = rng() * Math.PI * 2;
    const u2 = Math.min(-45, Math.max(-145, u + Math.cos(ang) * reach));
    const v2 = Math.min(16, Math.max(-21, v + Math.sin(ang) * reach));
    const busy = rng() < 0.75;
    add({
      role,
      a: inFrame(forum, u, v),
      b: still
        ? inFrame(forum, u + Math.cos(ang) * 0.1, v + Math.sin(ang) * 0.1)
        : inFrame(forum, u2, v2),
      speed: still ? 0 : 0.45 + rng() * 0.6,
      group: GROUP.forum,
      yMin: square,
      // Business is done in the morning; the courts rise at midday.
      start: busy ? 6.8 + rng() * 1.5 : 6.4 + rng(),
      end: busy ? 12 + rng() * 2.5 : 17 + rng() * 2,
      lift: 0.22,
    });
  }
  for (let i = 0; i < 170; i++) {
    const role = weighted(FORUM_ROLES, rng);
    const v = 6 + rng() * 8;
    const u = -40 + rng() * 120;
    const [start, end] = hours();
    add({
      role,
      a: inFrame(forum, u, v),
      b: inFrame(forum, u + 40 + rng() * 100, v),
      speed: 0.9 + rng() * 0.5,
      group: GROUP.forum,
      yMin: square,
      start,
      end,
      lift: 0.18,
    });
  }

  /* ---------------------------------------------------- the bath gardens */

  const BATHS = [
    { f: footprint("caracalla"), W: 330, D: 320, bd: 110 },
    { f: footprint("diocletian"), W: 356, D: 370, bd: 150 },
  ];
  for (const { f, W, D, bd } of BATHS) {
    const bz = -D * 0.1;
    const bands: [number, number][] = [
      [bz + bd / 2 + 6, D / 2 - 15],
      [-D / 2 + 15, bz - bd / 2 - 6],
    ];
    for (let i = 0; i < 300; i++) {
      const [z0, z1] = bands[rng() < 0.6 ? 0 : 1];
      const u = (rng() - 0.5) * (W - 84);
      const v = z0 + rng() * (z1 - z0);
      const still = rng() < 0.35;
      const reach = 4 + rng() * 18;
      const u2 = Math.max(
        -(W - 84) / 2,
        Math.min((W - 84) / 2, u + (rng() - 0.5) * reach * 2),
      );
      add({
        role: rng() < 0.07 ? "attendant" : "bather",
        a: inFrame(f, u, v),
        b: still ? inFrame(f, u + 0.1, v) : inFrame(f, u2, v),
        speed: still ? 0 : 0.5 + rng() * 0.5,
        group: GROUP.baths,
        // The baths fill from the eighth hour.
        start: 12.6 + rng() * 2,
        end: 17.5 + rng() * 1.8,
        lift: 0.2,
      });
    }
  }

  /* ---------------------------------- the games: Colosseum and the Circus */

  // Round the Colosseum, on its paved apron. A few are there every day.
  const colosseum = footprint("colosseum");
  for (let i = 0; i < 420; i++) {
    const t = rng() * Math.PI * 2;
    const off = 56 + rng() * 24;
    const u = (43.5 + off) * Math.cos(t);
    const v = (27.5 + off) * Math.sin(t);
    const t2 = t + (rng() - 0.5) * 0.3;
    const still = rng() < 0.4;
    add({
      role: rng() < 0.75 ? "spectator" : weighted(FORUM_ROLES, rng),
      a: inFrame(colosseum, u, v),
      b: still
        ? inFrame(colosseum, u * 0.999, v * 0.999)
        : inFrame(
            colosseum,
            (43.5 + off) * Math.cos(t2),
            (27.5 + off) * Math.sin(t2),
          ),
      speed: still ? 0 : 0.5 + rng() * 0.6,
      group: GROUP.games,
      start: 7 + rng() * 1.5,
      end: 15.5 + rng() * 2,
      rank: i < 50 ? rng() * 0.12 : 0.12 + rng() * 0.88,
      lift: 0.15,
      faction: Math.floor(rng() * 4),
    });
  }

  // On the Circus Maximus's seats, facing the track.
  const circus = footprint("circus");
  const seat = (o: number) => circusRow(o)?.y ?? 4.2;
  for (let i = 0; i < 1600; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    const o = rng() < 0.5 ? 2.5 + rng() * 9 : 13.5 + rng() * 10;
    const u = -295 + rng() * 550;
    const v = side * (40 + o);
    const faction = Math.floor(rng() * 4);
    add({
      role: "spectator",
      a: inFrame(circus, u, v),
      b: inFrame(circus, u, v - side * 0.1),
      speed: 0,
      group: GROUP.games,
      start: 7.5 + rng() * 1.2,
      end: 17 + rng() * 1.5,
      rank: 0.12 + rng() * 0.88,
      lift: seat(o),
      faction,
      tint: rng() < 0.55 ? FACTIONS[faction].cloth : undefined,
    });
  }

  // In the Ludus Magnus's arena: gladiators at the training posts and
  // sparring in pairs, and their trainers walking among them. On the sand,
  // facing their post or their partner (a standing agent faces along a to b).
  const ludus = footprint("ludus");
  const drill = (u: number, v: number, fu: number, fv: number) =>
    add({
      role: "gladiator",
      a: inFrame(ludus, u, v),
      b: inFrame(ludus, u + fu * 0.01, v + fv * 0.01),
      speed: 0,
      group: GROUP.street,
      start: 7 + rng() * 0.5,
      end: 15.5 + rng() * 1.5,
      rank: rng() * 0.3,
      lift: LUDUS_SAND,
    });
  for (const [x, z] of LUDUS_PALI)
    drill(x - Math.sign(x) * 1.1, z, Math.sign(x), 0);
  for (const u of [-7, 0, 7]) {
    for (const v of [-6, 6]) {
      drill(u - 1.4, v, 1, 0);
      drill(u + 1.4, v, -1, 0);
    }
  }
  for (const v of [-2, 2]) {
    add({
      role: "doctor",
      a: inFrame(ludus, -12, v),
      b: inFrame(ludus, 12, v),
      speed: 0.5 + rng() * 0.2,
      group: GROUP.street,
      start: 7,
      end: 16.5,
      rank: rng() * 0.3,
      lift: LUDUS_SAND,
    });
  }

  /* ------------------------------------------------------- the markets */

  const SHOPPERS: [RoleId, number][] = [
    ["servant", 14],
    ["matron", 7],
    ["idler", 5],
    ["traveller", 5],
    ["water", 2],
    ["scribe", 2],
    ["soldier", 2],
    ["mason", 3],
    ["spinner", 5],
  ];
  const stalls = stallPlaces();
  for (const [k, p] of stalls.entries()) {
    if (!p.stall) continue;
    const s = Math.sin(p.yaw);
    const c = Math.cos(p.yaw);
    /** So far to the side of whoever is served, and towards the counter. */
    const by = (side: number, on: number): Pt => [
      p.x + c * side + s * on,
      p.z - s * side + c * on,
    ];
    const back = by((rng() - 0.5) * 0.7, KEEPER_BACK);
    add({
      role: KEEPERS[p.stall.trade],
      a: back,
      b: [back[0] - s * 0.1, back[1] - c * 0.1],
      speed: 0,
      group: GROUP.street,
      start: 6.4,
      end: 18.6 + rng() * 0.5,
      rank: 0,
      lod: 0,
    });
    // Some at the counter, to either side: the middle is left for the player.
    for (const side of [-1, 1]) {
      if (rng() < 0.35) continue;
      const at = by(side * (0.85 + rng() * 0.4), 0.05 + rng() * 0.25);
      const [start, end] = hours();
      add({
        role: weighted(SHOPPERS, rng),
        a: at,
        b: [at[0] + s * 0.1, at[1] + c * 0.1],
        speed: 0,
        group: GROUP.street,
        start,
        end,
      });
    }
    // And others going from one stall to the next, or bringing the goods.
    const next = stalls
      .slice(k + 1)
      .find(
        (o) =>
          o.stall?.market === p.stall?.market &&
          Math.hypot(o.x - p.x, o.z - p.z) < 60,
      );
    if (!next) continue;
    const from = by((rng() - 0.5) * 2, -1.1 - rng());
    const to: Pt = [
      next.x - Math.sin(next.yaw) * 1.4,
      next.z - Math.cos(next.yaw) * 1.4,
    ];
    const brings = rng() < 0.3;
    add({
      role: brings ? "porter" : weighted(SHOPPERS, rng),
      a: from,
      b: to,
      speed: 0.7 + rng() * 0.4,
      group: GROUP.street,
      start: 6.4 + rng() * 1.5,
      end: 16 + rng() * 2.5,
      load: brings,
    });
  }

  return agents;
}
