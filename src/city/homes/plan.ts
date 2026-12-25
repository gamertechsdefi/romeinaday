/**
 * New Street (Vicus Novus), where every player has a home: a row of houses,
 * theirs the middle one; the great banner straight across from its door, a
 * square one on each side of it; a church at one end of the street and a
 * mosque at the other. None of it is ancient, like the museum.
 *
 * One plan, shared by the buildings (landmarks/vicus.ts), what is drawn in
 * them (Home.tsx, Street.tsx), what E does there and the game server. The
 * street's own frame: metres, origin at the footprint's centre on the
 * levelled ground, the homes' doors looking along +z. No three.js.
 */
import { FOOTPRINTS, type Footprint } from "../data/footprints";
import { groundAt } from "../world/heightfield";

export const VICUS = FOOTPRINTS.find((f) => f.id === "vicus") as Footprint;

/** The paving's top. */
export const STREET = 0.2;

/** The player's house: the middle of its room, and half the room's size. */
export const HOME = { x: 0, z: -21, hx: 5, hz: 4.6, floor: 0.36, high: 3.9 };
export const HOUSE_WALL = 0.4;
/** The front walls of the row, and its houses' width. */
export const FRONT = HOME.z + HOME.hz + HOUSE_WALL;
export const HOUSE_W = 12;
export const DOOR = { w: 1.9, h: 2.8 };

/** The church: its middle, half its length and width inside, its floor. */
export const CHURCH = { x: -49, z: -5, hx: 11, hz: 7, floor: 0.5 };
/** The mosque's hall, and the court before it (`court` metres deep). */
export const MOSQUE = { x: 51, z: -5, hx: 7, hz: 8, floor: 0.4, court: 10 };

/** The banners stand here, and look back at the homes. */
export const BANNER_Z = 5.2;
export const BANNERS = [
  { id: "street-left", size: "1x1", x: 10.6, w: 7.2, h: 7.2 },
  { id: "street-screen", size: "16x9", x: 0, w: 12.8, h: 7.2 },
  { id: "street-right", size: "1x1", x: -10.6, w: 7.2, h: 7.2 },
] as const;
/** The boards' lower edge. */
export const BANNER_Y = 1.7;

/* ------------------------------------------------------------- frames */

export function toWorld(lx: number, lz: number) {
  const c = Math.cos(VICUS.rot);
  const s = Math.sin(VICUS.rot);
  return { x: VICUS.x + lx * c - lz * s, z: VICUS.z + lx * s + lz * c };
}
export function toLocal(x: number, z: number) {
  const c = Math.cos(VICUS.rot);
  const s = Math.sin(VICUS.rot);
  const dx = x - VICUS.x;
  const dz = z - VICUS.z;
  return { x: dx * c + dz * s, z: -dx * s + dz * c };
}
/** A direction of the street's frame as a yaw in the city. */
export function toYaw(lx: number, lz: number) {
  const c = Math.cos(VICUS.rot);
  const s = Math.sin(VICUS.rot);
  return Math.atan2(lx * c - lz * s, lx * s + lz * c);
}
export const vicusGround = () => groundAt(VICUS.x, VICUS.z);

export type Room = "home" | "church" | "mosque";
type Hall = { x: number; z: number; hx: number; hz: number; floor: number };
const HALLS: [Room, Hall][] = [
  ["home", HOME],
  ["church", CHURCH],
  ["mosque", MOSQUE],
];

/** The room of the street someone at (x, z) is in, if any. */
export function roomIn(x: number, z: number): Room | null {
  const p = toLocal(x, z);
  for (const [id, r] of HALLS)
    if (Math.abs(p.x - r.x) < r.hx && Math.abs(p.z - r.z) < r.hz) return id;
  return null;
}
export const inHome = (x: number, z: number) => roomIn(x, z) === "home";

/** A height just above the floor there, under its roof. */
export function roomFloor(x: number, z: number) {
  const id = roomIn(x, z);
  const r = HALLS.find(([k]) => k === id)?.[1];
  return r ? vicusGround() + r.floor + 1.5 : undefined;
}

/* ----------------------------------------------------------- the home */

/** A point of the player's room: from its middle, +z to the door. */
export function inRoom(x: number, z: number) {
  return toWorld(HOME.x + x, HOME.z + z);
}
export function roomPoint(x: number, z: number) {
  const p = toLocal(x, z);
  return { x: p.x - HOME.x, z: p.z - HOME.z };
}

/** What there is to do in the room, and where one stands for it. */
export type Station = "bed" | "table" | "box";
export const STATIONS: { id: Station; x: number; z: number; r: number }[] = [
  { id: "bed", x: -2.5, z: -2.7, r: 1.6 },
  { id: "table", x: 2, z: -0.4, r: 1.5 },
  { id: "box", x: -3.6, z: 0.9, r: 1.2 },
];
/** Lying down: the feet, and the way they point is along +x. */
export const LYING = { x: -2.75, z: -3.75, y: 0.5 };

/** Where dust gathers. */
export const DUST: [number, number][] = [
  [-1.7, 3],
  [2.4, 2.7],
  [0.2, 1],
  [-0.9, -1.1],
  [1.5, -3],
];
export const DUST_R = 1.15;

export type HomeSpot = { station: Station } | { dust: number };
/** What is within reach in the room: `dust` is a bit for each dirty patch. */
export function spotAt(x: number, z: number, dust: number): HomeSpot | null {
  const p = roomPoint(x, z);
  let best: HomeSpot | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  const near = (sx: number, sz: number, r: number, spot: HomeSpot) => {
    const d = Math.hypot(p.x - sx, p.z - sz) / r;
    if (d < 1 && d < bestD) {
      bestD = d;
      best = spot;
    }
  };
  for (const s of STATIONS) near(s.x, s.z, s.r, { station: s.id });
  DUST.forEach(([dx, dz], i) => {
    if (dust & (1 << i)) near(dx, dz, DUST_R, { dust: i });
  });
  return best;
}

/** Where a visit, and a life, begins: at home, looking out of the door. */
export function homeStart() {
  return {
    ...inRoom(0, -0.6),
    yaw: toYaw(0, 1),
    y: vicusGround() + HOME.floor + 1.5,
  };
}
/** Before the door, in the street, facing it. */
export function homeDoor() {
  return { ...toWorld(HOME.x, FRONT + 2.2), yaw: toYaw(0, -1) };
}

/* -------------------------------------------------------- the worship */

export type Faith = "church" | "mosque";
/** Which way one prays: to the altar, and to Mecca. */
export const prayerYaw = (at: Faith) => toYaw(at === "church" ? -1 : 1, 0);

/** The house of prayer someone at (x, z) can pray in. */
export function prayerAt(x: number, z: number): Faith | null {
  const id = roomIn(x, z);
  if (id !== "church" && id !== "mosque") return null;
  const r = id === "church" ? CHURCH : MOSQUE;
  const p = toLocal(x, z);
  // Not in the doorway.
  const deep = id === "church" ? r.x + r.hx - p.x : p.x - (r.x - r.hx);
  return deep > 1.2 ? id : null;
}
/** Before each door, in the street, facing it. */
export function prayerDoor(at: Faith) {
  return at === "church"
    ? { ...toWorld(CHURCH.x + CHURCH.hx + 5.5, CHURCH.z), yaw: toYaw(-1, 0) }
    : {
        ...toWorld(MOSQUE.x - MOSQUE.hx - MOSQUE.court - 2.5, MOSQUE.z),
        yaw: toYaw(1, 0),
      };
}
/** So long at prayer, seconds, and it counts. */
export const PRAYER_S = 6;
