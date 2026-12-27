/**
 * Where a life can go in one move: its own places (the room, the work, the
 * customer waiting for bread) and the city's great monuments. Each is a spot
 * on open ground to stand on, found from the city's data.
 */

import { corner, RING } from "../arena/ring";
import { museumStart } from "../artifact/plan";
import { padSide } from "../balloon/place";
import { FOOTPRINTS, footprintDistance } from "../data/footprints";
import { LANDMARK_BY_ID, LANDMARKS } from "../data/landmarks";
import { WATER_LEVEL } from "../data/layout";
import {
  type Building,
  generateDistricts,
} from "../districts/generateDistricts";
import { homeStart, prayerDoor } from "../homes/plan";
import { ACROSS, ARRIVE, toWorld } from "../swim/place";
import { MARKETS } from "../trade/wares";
import { SPAWN } from "../walk/player";
import { groundAt } from "../world/heightfield";
import type { Life } from "./model";
import { BAKEHOUSE, marketStop, placeById } from "./places";

export type Destination = {
  id: string;
  name: string;
  /** A life's own places first, then the city's. */
  group: "yours" | "city";
  x: number;
  z: number;
  /** Which way to face on arrival (0 looks along +z). */
  yaw: number;
  /** Under a roof: a height just above the floor to land on. */
  y?: number;
};

/** Whether a disc at (x, z) is clear of houses. */
function clearOfHouses(buildings: Building[], x: number, z: number, r: number) {
  for (const b of buildings) {
    if (Math.abs(b.x - x) > 60 || Math.abs(b.z - z) > 60) continue;
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    const dx = x - b.x;
    const dz = z - b.z;
    const u = dx * c + dz * s;
    const v = -dx * s + dz * c;
    if (Math.abs(u) < b.w / 2 + r && Math.abs(v) < b.d / 2 + r) return false;
  }
  return true;
}

/**
 * A spot just outside a monument's footprint, on dry open ground and clear
 * of houses and other monuments, as near as can be to the side it is
 * usually seen from; facing it.
 */
function standBy(id: string, buildings: Building[]): Destination | null {
  const f = FOOTPRINTS.find((p) => p.id === id);
  const landmark = LANDMARK_BY_ID.get(id);
  if (!f || !landmark) return null;
  const [vx, vz] = landmark.view?.from ?? [-0.6, 0.8];
  const prefer = Math.atan2(vx, vz);
  const reach = f.shape === "circle" ? f.r : Math.hypot(f.w, f.d) / 2;
  const tries: number[] = [];
  for (let k = 0; k < 48; k++) {
    // Out from the preferred side, alternately either way round.
    tries.push(prefer + Math.ceil(k / 2) * (k % 2 ? 1 : -1) * (Math.PI / 24));
  }
  for (const gap of [6, 12, 20]) {
    for (const a of tries) {
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      // March out from the centre to just beyond the footprint's edge.
      let t = 0;
      const far = reach + gap + 4;
      while (t < far && footprintDistance(f, f.x + dx * t, f.z + dz * t) < gap)
        t += 2;
      const x = f.x + dx * t;
      const z = f.z + dz * t;
      if (footprintDistance(f, x, z) < gap) continue;
      if (groundAt(x, z) < WATER_LEVEL + 0.8) continue;
      if (!clearOfHouses(buildings, x, z, 2.5)) continue;
      if (FOOTPRINTS.some((o) => o !== f && footprintDistance(o, x, z) < 3))
        continue;
      return {
        id: `landmark:${id}`,
        name: landmark.english,
        group: "city",
        x,
        z,
        yaw: Math.atan2(f.x - x, f.z - z),
      };
    }
  }
  return null;
}

const home = (): Destination => ({
  id: "home",
  name: "Your home",
  group: "yours",
  ...homeStart(),
});

let cityStops: Destination[] | null = null;

/** The monuments, once: where to stand by each. */
function city(): Destination[] {
  if (cityStops) return cityStops;
  const { buildings } = generateDistricts();
  const stops: Destination[] = [
    {
      id: "artifact",
      name: "Artifact museum",
      group: "city",
      ...museumStart(),
    },
    {
      id: "balloon",
      name: "Balloon",
      group: "city",
      ...padSide(),
    },
    {
      id: "church",
      name: "Church",
      group: "city",
      ...prayerDoor("church"),
    },
    {
      id: "mosque",
      name: "Mosque",
      group: "city",
      ...prayerDoor("mosque"),
    },
    {
      id: "swimming",
      name: "Swimming race",
      group: "city",
      ...toWorld(ARRIVE.u, ARRIVE.v),
      yaw: ACROSS,
    },
    {
      id: "school",
      name: "Gladiators' school",
      group: "city",
      ...corner(RING.school),
    },
  ];
  // What there is to do by the river and in the streets.
  for (const [id, name] of [
    ["boats:campus", "Boats: Campus Martius"],
    ["fishing:0", "Fishing: Emporium quay"],
    ["tavern:emporium", "Dice: the Stork, Emporium"],
    ["tavern:colosseum", "Dice: the Seven Sages, Colosseum"],
  ]) {
    const p = placeById(id);
    if (p) stops.push({ id, name, group: "city", x: p.x, z: p.z, yaw: p.yaw });
  }
  for (const id of ["street", "emporium", "subura", "circus"] as const) {
    const p = marketStop(id);
    if (p)
      stops.push({
        id: `market:${id}`,
        name: `Market: ${MARKETS[id].at}`,
        group: "city",
        x: p.x,
        z: p.z,
        yaw: p.yaw,
      });
  }
  for (const l of LANDMARKS) {
    if (l.id === "colosseum") {
      // The walk's own start, on the Sacred Way by the Colosseum.
      stops.push({
        id: "landmark:colosseum",
        name: l.english,
        group: "city",
        x: SPAWN.x,
        z: SPAWN.z,
        yaw: -2.006,
      });
      continue;
    }
    const d = standBy(l.id, buildings);
    if (d) stops.push(d);
  }
  cityStops = stops;
  return stops;
}

function fromPlace(id: string, name: string): Destination | null {
  const p = placeById(id);
  if (!p) return null;
  // Arrive facing the place (an insula's door, a counter), as if just walked up.
  return { id, name, group: "yours", x: p.x, z: p.z, yaw: p.yaw };
}

/** Everywhere this life can go, in the order the panel lists them. */
export function destinations(life: Life): Destination[] {
  const own: (Destination | null)[] = [
    life.basket
      ? fromPlace(life.basket.to, `Deliver: ${life.basket.name}`)
      : null,
    home(),
    life.room ? fromPlace(life.room.id, "Your rented room") : null,
    fromPlace("measurers", "Emporium quay"),
    fromPlace(BAKEHOUSE, "Baker's, Emporium"),
  ];
  return [...own.filter((d): d is Destination => !!d), ...city()];
}

/** A stop in the city (the museum, a monument), for walking without a life. */
export function cityStop(id: string) {
  if (id === "home") return home();
  return city().find((d) => d.id === id) ?? null;
}

export function destinationById(life: Life, id: string) {
  return destinations(life).find((d) => d.id === id) ?? null;
}
