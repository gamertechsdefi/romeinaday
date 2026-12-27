/**
 * Where a life is lived: the spots in the city where the rules of model.ts
 * apply. The Emporium's quay (the barges, and the measurers' table where the
 * guild hires and pays), the bakeries (one by the Emporium, and one at the
 * head of each queue for the dole bread), an insula with rooms to let, and
 * the households the Emporium's baker sends bread to. All found from the
 * city's own data, the same on every visit.
 */

import { HOARDINGS } from "../artifact/hoardings";
import { landings, quayEdge } from "../boat/place";
import { ROADS } from "../data/city";
import { FOOTPRINTS, footprintDistance } from "../data/footprints";
import { WATER_LEVEL } from "../data/layout";
import {
  type Building,
  generateDistricts,
} from "../districts/generateDistricts";
import { homeDoor, prayerDoor } from "../homes/plan";
import { allAgents } from "../people/agents";
import { QUAY, QUAY_INNER, QUAY_OUTER } from "../people/quay";
import {
  type MarketId,
  type Stall,
  TRADERS,
  type TradeId,
} from "../trade/wares";
import { groundAt } from "../world/heightfield";
import type { PlaceKind } from "./model";

export type Place = {
  id: string;
  kind: PlaceKind | "start";
  name: string;
  x: number;
  z: number;
  /** Which way someone standing there faces it, radians (0 looks along +z). */
  yaw: number;
  /** Within this many metres, the player is at the place. */
  radius: number;
  /** A stall or shop in one of the markets: whose it is. */
  stall?: Stall;
};

/** The bakery by the Emporium, which hires hands to carry its bread. */
export const BAKEHOUSE = "bakery:emporium";

/** The baker's customers, round about. */
const CUSTOMERS = [
  "Fabius the fuller",
  "the cook-shop at the crossroads",
  "Sabina's household",
  "Marcus the cobbler",
  "the Aemilii's insula",
  "the tavern by the Horrea",
  "Gaius the ropemaker",
  "the widow Pompeia",
  "the barber's shop",
  "Felix the potter",
  "the lamp-makers",
  "Restitutus the smith",
];

/** The stretch of quay the player works: its middle. */
const Q = QUAY[Math.floor(QUAY.length / 2)];
const along = (d: number, out: number): [number, number] => [
  Q.x + Q.tx * d + Q.nx * out,
  Q.z + Q.tz * d + Q.nz * out,
];
const faceTo = (fx: number, fz: number, tx: number, tz: number) =>
  Math.atan2(tx - fx, tz - fz);

/** Whether a disc of radius r at (x, z) overlaps any building but `own`. */
function blocked(
  buildings: Building[],
  x: number,
  z: number,
  r: number,
  own: Building | null,
) {
  for (const b of buildings) {
    if (b === own || Math.abs(b.x - x) > 60 || Math.abs(b.z - z) > 60) continue;
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    const dx = x - b.x;
    const dz = z - b.z;
    const u = dx * c + dz * s;
    const v = -dx * s + dz * c;
    if (Math.abs(u) < b.w / 2 + r && Math.abs(v) < b.d / 2 + r) return true;
  }
  return false;
}

/**
 * A door near (x, z): the house nearest it with a face that opens onto clear
 * ground (a street, not the house next door), preferring the face towards
 * (tx, tz). Returns where to stand outside it, and the way to face it.
 */
function doorNear(
  buildings: Building[],
  x: number,
  z: number,
  tx: number,
  tz: number,
  skip: Set<Building>,
): [number, number, number] | null {
  const near = buildings
    .filter(
      (b) =>
        !skip.has(b) &&
        // Houses, not the city's great halls.
        b.w <= 40 &&
        b.d <= 40 &&
        b.w >= 8 &&
        b.d >= 8 &&
        Math.hypot(b.x - x, b.z - z) < 150,
    )
    .sort(
      (a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z),
    );
  for (const b of near.slice(0, 30)) {
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    const faces: [number, number, number][] = [
      [c, s, b.w / 2],
      [-c, -s, b.w / 2],
      [-s, c, b.d / 2],
      [s, -c, b.d / 2],
    ];
    let best: [number, number, number] | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const [nx, nz, half] of faces) {
      const px = b.x + nx * (half + 1.2);
      const pz = b.z + nz * (half + 1.2);
      // Room to stand, and a street beyond.
      if (blocked(buildings, px, pz, 0.6, b)) continue;
      if (
        blocked(
          buildings,
          b.x + nx * (half + 3.5),
          b.z + nz * (half + 3.5),
          1.2,
          b,
        )
      )
        continue;
      const d = Math.hypot(px - tx, pz - tz);
      if (d < bestD) {
        bestD = d;
        best = [px, pz, Math.atan2(-nx, -nz)];
      }
    }
    if (best) {
      skip.add(b);
      return best;
    }
  }
  return null;
}

/** Where the stables are wanted: by what draws people. */
const STABLES: [id: string, name: string, x: number, z: number][] = (() => {
  const by = (id: string, dx: number, dz: number): [number, number] => {
    const f = FOOTPRINTS.find((p) => p.id === id);
    return [(f?.x ?? 0) + dx, (f?.z ?? 0) + dz];
  };
  const [ex, ez] = along(-60, QUAY_OUTER + 30);
  return [
    ["colosseum", "The stable by the Colosseum", 469, 240],
    ["circus", "The stable by the Circus Maximus", -40, 815],
    ["campus", "The stable on the Campus Martius", ...by("pantheon", -60, 90)],
    ["emporium", "The stable by the Emporium", ex, ez],
    [
      "baths",
      "The stable by the Baths of Caracalla",
      ...by("caracalla", -40, -190),
    ],
  ];
})();

/** How far (x, z) is from the edge of the nearest road, metres. */
function fromRoads(x: number, z: number) {
  let best = Number.POSITIVE_INFINITY;
  for (const r of ROADS)
    for (let i = 1; i < r.points.length; i++) {
      const [ax, az] = r.points[i - 1];
      const [bx, bz] = r.points[i];
      const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2),
      );
      const d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z);
      best = Math.min(best, d - r.width / 2);
    }
  return best;
}

/** A level yard clear of houses, monuments and roads, as near (x, z) as can be. */
function yardNear(
  buildings: Building[],
  x: number,
  z: number,
  /** Its half width, how level, how far its front is, and what to keep off. */
  size = 4.2,
  flat = 0.7,
  front = 2.6,
  keep: readonly { x: number; z: number; r?: number }[] = [],
  /** From each of those, unless it says itself. */
  apart = 9,
  far = 260,
  /** Nothing of `keep` before its front either. */
  clearFront = false,
  /** Where to begin looking, when all nearer has been tried. */
  nearest = 0,
) {
  const open = (px: number, pz: number, r: number) =>
    !blocked(buildings, px, pz, r, null) &&
    FOOTPRINTS.every((f) => footprintDistance(f, px, pz) > r);
  for (let r = nearest; r < far; r += 4) {
    const n = Math.max(1, Math.round((r * Math.PI * 2) / 6));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const px = x + Math.sin(a) * r;
      const pz = z + Math.cos(a) * r;
      if (!open(px, pz, size) || fromRoads(px, pz) < size + 0.8) continue;
      if (
        keep.some((k) => Math.hypot(k.x - px, k.z - pz) < size + (k.r ?? apart))
      )
        continue;
      const y = groundAt(px, pz);
      if (y < WATER_LEVEL + 1) continue;
      const level = [
        [size - 0.2, 0],
        [0.2 - size, 0],
        [0, size - 0.2],
        [0, 0.2 - size],
      ].every(([dx, dz]) => Math.abs(groundAt(px + dx, pz + dz) - y) < flat);
      if (!level) continue;
      // Its front on the most open side: horses need room to come out.
      for (const out of [size + 7.8, size + 3.8, size + 1.8])
        for (let i = 0; i < 16; i++) {
          const yaw = (i / 16) * Math.PI * 2;
          const dx = Math.sin(yaw);
          const dz = Math.cos(yaw);
          let clear = true;
          for (let d = size; d <= out && clear; d += 2)
            clear =
              open(px + dx * d, pz + dz * d, 2) &&
              (!clearFront ||
                keep.every(
                  (k) => Math.hypot(k.x - px - dx * d, k.z - pz - dz * d) > 1.9,
                ));
          if (clear)
            return {
              x: px + dx * front,
              z: pz + dz * front,
              yaw: yaw + Math.PI,
              r,
            };
        }
    }
  }
  return null;
}

/** Where the markets are held. */
const MARKET_AT: [MarketId, number, number][] = [
  ["street", 400, -190],
  ["forum", 170, -90],
  ["subura", 420, -420],
  ["colosseum", 400, 200],
  ["circus", -380, 640],
  ["campus", -620, -480],
  ["emporium", ...along(20, QUAY_OUTER + 40)],
  ["baths", 440, 1290],
];
/** Whose stalls stand in the open, and whose shops are in the houses round. */
const IN_THE_OPEN: TradeId[] = [
  "grocer",
  "merchant",
  "draper",
  "potter",
  "butcher",
  "spicer",
  "grocer",
  "glazier",
];
const IN_THE_HOUSES: TradeId[] = [
  "cook",
  "barber",
  "smith",
  "banker",
  "glazier",
  "butcher",
  "draper",
];
/** A shop's customers stand this much further out than a caller at a door:
 * the keeper needs room behind the counter. */
const COUNTER_OUT = 1;

/** The stalls and shops of the markets, clear of all there is already. */
function marketStalls(
  buildings: Building[],
  places: readonly Place[],
  levelDoor: (
    x: number,
    z: number,
    of: Building[],
  ) => [number, number, number] | null,
) {
  const out: Place[] = [];
  const keep: { x: number; z: number; r?: number }[] = [
    ...places,
    ...HOARDINGS.map((h) => ({ x: h.x, z: h.z, r: 5 })),
  ];
  const put = (
    market: MarketId,
    trade: TradeId,
    open: boolean,
    at: { x: number; z: number; yaw: number },
  ) => {
    keep.push(
      { x: at.x, z: at.z, r: 1.9 },
      { x: at.x + Math.sin(at.yaw), z: at.z + Math.cos(at.yaw), r: 1.9 },
    );
    out.push({
      id: `stall:${market}:${out.length}`,
      kind: "stall",
      name: TRADERS[trade].name,
      ...at,
      radius: 1.9,
      stall: { market, trade, open },
    });
  };
  for (const [market, x, z] of MARKET_AT) {
    const near = buildings.filter(
      (b) => Math.abs(b.x - x) < 200 && Math.abs(b.z - z) < 200,
    );
    let r = 0;
    for (const trade of IN_THE_OPEN) {
      const at = yardNear(near, x, z, 2.5, 0.45, 1.3, keep, 6, 150, true, r);
      if (!at) break;
      r = at.r;
      put(market, trade, true, { x: at.x, z: at.z, yaw: at.yaw });
    }
    IN_THE_HOUSES.forEach((trade, i) => {
      for (let k = 0; k < 5; k++) {
        const a = (i / IN_THE_HOUSES.length + k * 0.38) * Math.PI * 2;
        const far = 22 + k * 9;
        const door = levelDoor(
          x + Math.sin(a) * far,
          z + Math.cos(a) * far,
          near,
        );
        if (!door) continue;
        const [dx, dz, yaw] = door;
        const at = {
          x: dx - Math.sin(yaw) * COUNTER_OUT,
          z: dz - Math.cos(yaw) * COUNTER_OUT,
          yaw,
        };
        if (
          Math.hypot(at.x - x, at.z - z) > 120 ||
          FOOTPRINTS.some((f) => footprintDistance(f, at.x, at.z) < 3) ||
          fromRoads(at.x, at.z) < 0.5 ||
          keep.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < 4.5)
        )
          continue;
        put(market, trade, false, at);
        break;
      }
    });
  }
  return out;
}

type Fixed = { places: Place[]; buildings: Building[] };
let fixed: Fixed | null = null;
/** The places that do not depend on where the crowd stands. */
function fixedPlaces(): Fixed {
  if (fixed) return fixed;
  const places: Place[] = [];

  // The quay: barges at its face, the measurers at its back.
  const [bx, bz] = along(0, QUAY_INNER + 3);
  const [mx, mz] = along(0, QUAY_OUTER - 1);
  places.push({
    id: "barges",
    kind: "barges",
    name: "The grain barges",
    x: bx,
    z: bz,
    yaw: faceTo(mx, mz, bx, bz),
    radius: 3.5,
  });
  places.push({
    id: "measurers",
    kind: "measurers",
    name: "The measurers' table",
    x: mx,
    z: mz,
    yaw: faceTo(bx, bz, mx, mz),
    radius: 2.6,
  });
  const [sx, sz] = along(6, QUAY_OUTER - 4);
  places.push({
    id: "start",
    kind: "start",
    name: "The Emporium",
    x: sx,
    z: sz,
    yaw: faceTo(sx, sz, bx, bz),
    radius: 0,
  });

  // New Street: their own door, and the houses of prayer. Only to find the
  // way there: what one does inside goes by the room (homes/plan.ts).
  places.push(
    {
      id: "home",
      kind: "house",
      name: "Your home",
      ...homeDoor(),
      radius: 0,
    },
    {
      id: "church",
      kind: "church",
      name: "The church",
      ...prayerDoor("church"),
      radius: 0,
    },
    {
      id: "mosque",
      kind: "mosque",
      name: "The mosque",
      ...prayerDoor("mosque"),
      radius: 0,
    },
  );

  // An insula with rooms to let, and a bakery, in the streets behind.
  const { buildings } = generateDistricts();
  const used = new Set<Building>();
  const [ix, iz] = along(-20, QUAY_OUTER + 45);
  const insula = doorNear(buildings, ix, iz, mx, mz, used);
  if (insula) {
    places.push({
      id: "insula",
      kind: "insula",
      name: "An insula by the Emporium",
      x: insula[0],
      z: insula[1],
      yaw: insula[2],
      radius: 2.4,
    });
  }
  const [kx, kz] = along(30, QUAY_OUTER + 35);
  const bakery = doorNear(buildings, kx, kz, mx, mz, used);
  if (bakery) {
    places.push({
      id: BAKEHOUSE,
      kind: "bakery",
      name: "The baker's by the Emporium",
      x: bakery[0],
      z: bakery[1],
      yaw: bakery[2],
      radius: 2.4,
    });
  }

  // The baker's customers: doors all round, near and further off.
  if (bakery) {
    CUSTOMERS.forEach((name, k) => {
      const angle = (k / CUSTOMERS.length) * Math.PI * 2 + 0.4;
      const far = 90 + ((k * 5) % CUSTOMERS.length) * 30;
      const door = doorNear(
        buildings,
        bakery[0] + Math.sin(angle) * far,
        bakery[1] + Math.cos(angle) * far,
        bakery[0],
        bakery[1],
        used,
      );
      if (!door) return;
      places.push({
        id: `customer:${k}`,
        kind: "customer",
        name,
        x: door[0],
        z: door[1],
        yaw: door[2],
        radius: 2.4,
      });
    });
  }

  // Stables with horses to let.
  for (const [id, name, x, z] of STABLES) {
    const yard = yardNear(buildings, x, z);
    if (yard)
      places.push({
        id: `stable:${id}`,
        kind: "stable",
        name,
        ...yard,
        radius: 3.2,
      });
  }

  /** A door not on a ledge: level ground for a few steps before it. */
  const levelDoor = (x0: number, z0: number, of = buildings) => {
    let door: ReturnType<typeof doorNear> = null;
    for (let k = 0; k < 24 && !door; k++) {
      const x = x0 + Math.sin(k * 2.4) * k * 9;
      const z = z0 + Math.cos(k * 2.4) * k * 9;
      const at = doorNear(of, x, z, x, z - 60, used);
      if (!at) continue;
      const [dx, dz, yaw] = at;
      const y = groundAt(dx, dz);
      const level = [3, 6, 9].every(
        (d) =>
          Math.abs(
            groundAt(dx - Math.sin(yaw) * d, dz - Math.cos(yaw) * d) - y,
          ) <
          0.35 + d * 0.09,
      );
      if (level) door = at;
    }
    return door;
  };

  // Armourers, who sell weapons and what helps against them.
  for (const [id, name, x0, z0] of [
    ["colosseum", "The armourer by the Colosseum", 455, 250],
    ["emporium", "The armourer by the Emporium", ...along(60, QUAY_OUTER + 40)],
    ["circus", "The armourer by the Circus Maximus", -60, 800],
  ] as [string, string, number, number][]) {
    const door = levelDoor(x0, z0);
    if (door)
      places.push({
        id: `shop:${id}`,
        kind: "shop",
        name,
        x: door[0],
        z: door[1],
        yaw: door[2],
        radius: 2.6,
      });
  }

  // The watch's station, with its cells, in a yard of its own (station.ts).
  const keep = places.filter((p) => p.kind === "stable" || p.kind === "shop");
  const yard = [0.35, 0.7, 1.1]
    .map((flat) => yardNear(buildings, 500, 330, 7, flat, 7.4, keep))
    .find(Boolean);
  if (yard)
    places.push({
      id: "watch",
      kind: "watch",
      name: "The station of the watch",
      ...yard,
      radius: 2.6,
    });

  // Taverns, with a table for dice.
  for (const [id, name, x0, z0] of [
    ["emporium", "The Stork, a tavern", ...along(95, QUAY_OUTER + 45)],
    ["colosseum", "The Seven Sages, a tavern", 420, 130],
    ["campus", "The Phoenix, a tavern", -640, -420],
  ] as [string, string, number, number][]) {
    const door = levelDoor(x0, z0);
    if (door && (!yard || Math.hypot(door[0] - yard.x, door[1] - yard.z) > 18))
      places.push({
        id: `tavern:${id}`,
        kind: "tavern",
        name,
        x: door[0],
        z: door[1],
        yaw: door[2],
        radius: 2.8,
      });
  }

  // The river: skiffs at the landings, and good water off the quay.
  for (const l of landings())
    places.push({
      id: `boats:${l.id}`,
      kind: "boats",
      name: l.name,
      x: l.x - Math.sin(l.yaw) * 1.1,
      z: l.z - Math.cos(l.yaw) * 1.1,
      yaw: l.yaw,
      radius: 3.2,
    });
  for (const [k, at] of [9 / 16, 11 / 16, 13 / 16].entries()) {
    const e = quayEdge(at);
    places.push({
      id: `fishing:${k}`,
      kind: "fishing",
      name: "Good water for fishing",
      x: e.x - Math.sin(e.yaw) * 1,
      z: e.z - Math.cos(e.yaw) * 1,
      yaw: e.yaw,
      radius: 3,
    });
  }
  const [fx, fz] = along(24, QUAY_INNER + 6);
  const [gx, gz] = along(24, QUAY_INNER + 9);
  places.push({
    id: "fishmonger",
    kind: "fishmonger",
    name: "The fishmonger on the quay",
    x: fx,
    z: fz,
    yaw: faceTo(fx, fz, gx, gz),
    radius: 2.6,
  });

  places.push(...marketStalls(buildings, places, levelDoor));
  fixed = { places, buildings };
  return fixed;
}

/** The stalls and shops of the markets, for those who stand at them. */
export const stallPlaces = () =>
  fixedPlaces().places.filter((p) => p.kind === "stall");

/** Where one comes to a market: its first stall in the open. */
export const marketStop = (id: MarketId) =>
  stallPlaces().find((p) => p.stall?.market === id) ?? null;

let cache: { agents: number; places: Place[] } | null = null;

/** Every place there is to go. */
export function lifePlaces(): Place[] {
  const agents = allAgents();
  if (cache && cache.agents === agents.length) return cache.places;
  const { places: first, buildings } = fixedPlaces();
  const places = [...first];

  // A bakery at the head of every queue for the dole bread.
  agents.forEach((a, i) => {
    if (a.role !== "recipient" || a.rank !== 0) return;
    const dx = a.bx - a.ax;
    const dz = a.bz - a.az;
    const l = Math.hypot(dx, dz) || 1;
    const x = a.ax + (dx / l) * 1.6;
    const z = a.az + (dz / l) * 1.6;
    places.push({
      id: `bakery:${i}`,
      kind: "bakery",
      name: "A bakery",
      x,
      z,
      yaw: Math.atan2(dx, dz),
      radius: 2.4,
    });
  });

  // Rails with horses tied up: along the roads, and by what draws people.
  const spots: [number, number][] = [];
  for (const p of places)
    if (p.kind !== "bakery" || p.id === BAKEHOUSE) spots.push([p.x, p.z]);
  for (const f of FOOTPRINTS)
    for (const side of [-1, 1])
      spots.push([f.x + Math.sin(f.rot) * side * 90, f.z + side * 90]);
  for (const road of ROADS)
    for (let i = 1; i < road.points.length; i++) {
      const [ax, az] = road.points[i - 1];
      const [bx, bz] = road.points[i];
      const l = Math.hypot(bx - ax, bz - az);
      for (let d = 60; d < l; d += 130) {
        const side = Math.round(d / 130) % 2 ? 1 : -1;
        const off = side * (road.width / 2 + 5);
        spots.push([
          ax + ((bx - ax) * d - (bz - az) * off) / l,
          az + ((bz - az) * d + (bx - ax) * off) / l,
        ]);
      }
    }
  const taken: { x: number; z: number }[] = [...places];
  const tied: { x: number; z: number }[] = [];
  let n = 0;
  for (const [x, z] of spots) {
    if (Math.hypot(x, z) > 2400) continue;
    if (tied.some((t) => Math.hypot(t.x - x, t.z - z) < 60)) continue;
    const by = buildings.filter(
      (b) => Math.abs(b.x - x) < 130 && Math.abs(b.z - z) < 130,
    );
    const spot = yardNear(by, x, z, 2.6, 0.5, 2.4, taken, 4, 45);
    if (!spot) continue;
    if (tied.some((t) => Math.hypot(t.x - spot.x, t.z - spot.z) < 45)) continue;
    taken.push(spot);
    tied.push(spot);
    places.push({
      id: `rail:${n++}`,
      kind: "rail",
      name: "Horses tied up",
      ...spot,
      radius: 2.4,
    });
  }

  cache = { agents: agents.length, places };
  return places;
}

export function placeById(id: string) {
  return lifePlaces().find((p) => p.id === id) ?? null;
}

/** The place the player stands at, if any. */
export function placeAt(x: number, z: number) {
  let best: Place | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const p of lifePlaces()) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < p.radius && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** The nearest place of a kind. */
export function nearest(kind: Place["kind"], x: number, z: number) {
  let best: Place | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const p of lifePlaces()) {
    if (p.kind !== kind) continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
