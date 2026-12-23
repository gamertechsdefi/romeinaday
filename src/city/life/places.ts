/**
 * Where a life is lived: the spots in the city where the rules of model.ts
 * apply. The Emporium's quay (the barges, and the measurers' table where the
 * guild hires and pays), the bakeries (one by the Emporium, and one at the
 * head of each queue for the dole bread), an insula with rooms to let, and
 * the households the Emporium's baker sends bread to. All found from the
 * city's own data, the same on every visit.
 */
import {
  type Building,
  generateDistricts,
} from "../districts/generateDistricts";
import { allAgents } from "../people/agents";
import { QUAY, QUAY_INNER, QUAY_OUTER } from "../people/quay";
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
  own: Building,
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

let cache: { agents: number; places: Place[] } | null = null;

/** Every place there is to go. */
export function lifePlaces(): Place[] {
  const agents = allAgents();
  if (cache && cache.agents === agents.length) return cache.places;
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
