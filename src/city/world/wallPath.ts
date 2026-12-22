import {
  ROADS,
  WALL_EAST,
  WALL_RIVER_NORTH_Z,
  WALL_RIVER_SOUTH_Z,
  WALL_TRASTEVERE,
} from "../data/city";
import { TIBER_WIDTH } from "../data/layout";
import {
  crossing,
  distanceToPolyline,
  distanceToSegment,
  type Pt,
  pointInPolygon,
  signedArea,
} from "../lib/geo";
import { groundAt, riverDistanceAt, tiberCurve } from "./heightfield";

/** Curtain wall height above the ground (after Maxentius raised it). */
export const WALL_HEIGHT = 11;
export const WALL_THICKNESS = 4;
/** A tower every 100 Roman feet. */
const TOWER_SPACING = 29.6;
/** Half the width of a gate opening. */
const GATE_HALF = 7;
/** How far the river wall stands back from the Tiber's centre line. */
const RIVER_SETBACK = 78;

/** The east-bank stretch, from the river itself, south to north. */
function riverRun(): Pt[] {
  const pts = tiberCurve.getSpacedPoints(600);
  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.z < WALL_RIVER_NORTH_Z || p.z > WALL_RIVER_SOUTH_Z) continue;
    if (i % 4 !== 0) continue;
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const tx = b.x - a.x;
    const tz = b.z - a.z;
    const l = Math.hypot(tx, tz) || 1;
    let nx = -tz / l;
    let nz = tx / l;
    // Stand on the city's side: the side facing the Forum.
    if (nx * -p.x + nz * -p.z < 0) {
      nx = -nx;
      nz = -nz;
    }
    out.push([p.x + nx * RIVER_SETBACK, p.z + nz * RIVER_SETBACK]);
  }
  return out.reverse();
}

let polygon: Pt[] | null = null;

/** The whole circuit as one closed polygon, clockwise from Porta Flaminia. */
export function wallPolygon(): Pt[] {
  if (!polygon) polygon = [...WALL_EAST, ...WALL_TRASTEVERE, ...riverRun()];
  return polygon;
}

export function insideWalls(x: number, z: number) {
  return pointInPolygon(x, z, wallPolygon());
}

export function distanceToWall(x: number, z: number) {
  return distanceToPolyline(x, z, wallPolygon(), true);
}

/* --------------------------------------------------------------- pieces */

/** A straight run of brick, or a tower, as an oriented box. */
export type WallBox = {
  x: number;
  z: number;
  /** Length along the wall, and thickness across it. */
  len: number;
  thick: number;
  rot: number;
  bottom: number;
  top: number;
};

export type GateTower = {
  x: number;
  z: number;
  r: number;
  bottom: number;
  top: number;
};

function gatePoints(poly: Pt[]) {
  const gates: Pt[] = [];
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      for (let j = 0; j < poly.length; j++) {
        const c = poly[j];
        const d = poly[(j + 1) % poly.length];
        const t = crossing(a, b, c, d);
        if (t === null) continue;
        const g: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        if (!gates.some((o) => Math.hypot(o[0] - g[0], o[1] - g[1]) < 20)) {
          gates.push(g);
        }
      }
    }
  }
  return gates;
}

export function buildWalls() {
  const poly = wallPolygon();
  const gates = gatePoints(poly);
  // Outward is to the right of travel when the ring winds counter-clockwise
  // (positive area), to the left when it winds clockwise.
  const sign = signedArea(poly) < 0 ? 1 : -1;
  const curtain: WallBox[] = [];
  const towers: WallBox[] = [];
  const gateTowers: GateTower[] = [];
  const wet = (x: number, z: number) =>
    riverDistanceAt(x, z) < TIBER_WIDTH / 2 + 6;

  for (let j = 0; j < poly.length; j++) {
    const a = poly[j];
    const b = poly[(j + 1) % poly.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1) continue;
    const ux = dx / len;
    const uz = dz / len;
    const ox = -uz * sign;
    const oz = ux * sign;
    const rot = Math.atan2(dz, dx);
    const at = (s: number): Pt => [a[0] + ux * s, a[1] + uz * s];

    // Cut the edge into runs between gates.
    const cuts = gates
      .filter((g) => distanceToSegment(g[0], g[1], a[0], a[1], b[0], b[1]) < 2)
      .map((g) => (g[0] - a[0]) * ux + (g[1] - a[1]) * uz)
      .sort((p, q) => p - q);
    const runs: [number, number, boolean][] = []; // start, end, starts at gate
    let start = 0;
    let fromGate = false;
    for (const c of cuts) {
      runs.push([start, Math.max(start, c - GATE_HALF), fromGate]);
      start = Math.min(len, c + GATE_HALF);
      fromGate = true;
    }
    runs.push([start, len, fromGate]);

    for (const [s, e, startsAtGate] of runs) {
      if (e - s < 2) continue;
      const n = Math.max(1, Math.round((e - s) / TOWER_SPACING));
      const step = (e - s) / n;
      for (let k = 0; k < n; k++) {
        const [cx, cz] = at(s + (k + 0.5) * step);
        if (!wet(cx, cz)) {
          const [sx, sz] = at(s + k * step);
          const [ex, ez] = at(s + (k + 1) * step);
          const ground = Math.min(
            groundAt(sx, sz),
            groundAt(ex, ez),
            groundAt(cx, cz),
          );
          curtain.push({
            x: cx,
            z: cz,
            len: step + 0.6,
            thick: WALL_THICKNESS,
            rot,
            bottom: ground - 3,
            top: groundAt(cx, cz) + WALL_HEIGHT,
          });
        }
        if (k === 0 && startsAtGate) continue;
        const [tx, tz] = at(s + k * step);
        if (wet(tx, tz)) continue;
        const g = groundAt(tx, tz);
        towers.push({
          x: tx + ox * 2.5,
          z: tz + oz * 2.5,
          len: 7.5,
          thick: 7,
          rot,
          bottom: g - 3,
          top: g + WALL_HEIGHT + 4,
        });
      }
    }

    // Each gate on this edge: an arched passage under a bridge of wall,
    // flanked by two round towers.
    for (const c of cuts) {
      const [gx, gz] = at(c);
      if (wet(gx, gz)) continue;
      const g = groundAt(gx, gz);
      curtain.push({
        x: gx,
        z: gz,
        len: GATE_HALF * 2 + 1,
        thick: WALL_THICKNESS + 1,
        rot,
        bottom: g + 7,
        top: g + WALL_HEIGHT + 1.5,
      });
      for (const side of [-1, 1]) {
        const [px, pz] = at(c + side * (GATE_HALF + 5));
        const pg = groundAt(px, pz);
        gateTowers.push({
          x: px + ox * 3,
          z: pz + oz * 3,
          r: 6.5,
          bottom: pg - 3,
          top: pg + WALL_HEIGHT + 7,
        });
      }
    }
  }

  return { curtain, towers, gateTowers, gates };
}
