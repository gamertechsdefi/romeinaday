/**
 * The city drawn flat, for the minimap and the full map: the land, the
 * river, the walls, the roads, every house and the monuments, painted once
 * onto an offscreen canvas in the world's own frame (metres, +x east, +z
 * south), then copied with whatever pan, zoom and turn a view needs.
 */

import { byPad } from "../balloon/place";
import {
  AQUEDUCTS,
  GARDENS,
  HORREA,
  ROADS,
  WALL_EAST,
  WALL_TRASTEVERE,
} from "../data/city";
import { FOOTPRINTS, footprintDistance } from "../data/footprints";
import { LANDMARK_BY_ID, LANDMARKS } from "../data/landmarks";
import { HILLS, TIBER_POINTS, TIBER_WIDTH } from "../data/layout";
import { generateDistricts } from "../districts/generateDistricts";
import { roomIn, VICUS } from "../homes/plan";
import type { Pt } from "../lib/geo";
import { toCourse } from "../swim/place";
import { riverDistanceAt } from "../world/heightfield";

/** The part of the world the map shows, metres. */
export const BOUNDS = { x0: -2500, z0: -2800, x1: 2900, z1: 2500 };
/** Metres per pixel of the painted map. */
const MPP = 2.5;

export const MAP_COLOURS = {
  land: "#e8dcc0",
  outside: "#dccfae",
  hill: "rgba(150,118,72,0.16)",
  garden: "rgba(118,134,72,0.28)",
  water: "#86a4a6",
  waterEdge: "#5f7f82",
  road: "#f6eedb",
  roadEdge: "rgba(120,96,64,0.45)",
  house: "rgba(132,98,66,0.55)",
  wall: "#6b5a45",
  monument: "#b5532c",
  ink: "#2b2118",
};

let painted: HTMLCanvasElement | null = null;

function polyline(ctx: CanvasRenderingContext2D, pts: readonly Pt[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}

/** A smooth line through the points (for the river). */
function smooth(ctx: CanvasRenderingContext2D, pts: readonly Pt[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, z] = pts[i];
    const [nx, nz] = pts[i + 1];
    ctx.quadraticCurveTo(x, z, (x + nx) / 2, (z + nz) / 2);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}

/** The painted city, made the first time it is asked for. */
export function mapCanvas(): HTMLCanvasElement {
  if (painted) return painted;
  const w = Math.round((BOUNDS.x1 - BOUNDS.x0) / MPP);
  const h = Math.round((BOUNDS.z1 - BOUNDS.z0) / MPP);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  // Draw in metres from here on.
  ctx.scale(1 / MPP, 1 / MPP);
  ctx.translate(-BOUNDS.x0, -BOUNDS.z0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.fillStyle = MAP_COLOURS.outside;
  ctx.fillRect(
    BOUNDS.x0,
    BOUNDS.z0,
    BOUNDS.x1 - BOUNDS.x0,
    BOUNDS.z1 - BOUNDS.z0,
  );

  // Inside the walls a lighter ground: the walls, closed along the river.
  ctx.fillStyle = MAP_COLOURS.land;
  polyline(ctx, [
    ...WALL_EAST,
    ...[...TIBER_POINTS].reverse().filter(([, z]) => z > -2054 && z < 1790),
  ]);
  ctx.closePath();
  ctx.fill();
  polyline(ctx, WALL_TRASTEVERE);
  ctx.closePath();
  ctx.fill();

  for (const hill of HILLS) {
    ctx.save();
    ctx.translate(hill.x, hill.z);
    ctx.rotate(hill.rot);
    ctx.fillStyle = MAP_COLOURS.hill;
    for (const k of [1, 0.7, 0.4]) {
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        hill.rx * k * 1.2,
        hill.rz * k * 1.2,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle = MAP_COLOURS.garden;
  for (const g of GARDENS) {
    ctx.beginPath();
    ctx.arc(g.x, g.z, g.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // The Tiber.
  smooth(ctx, TIBER_POINTS);
  ctx.strokeStyle = MAP_COLOURS.waterEdge;
  ctx.lineWidth = TIBER_WIDTH + 8;
  ctx.stroke();
  ctx.strokeStyle = MAP_COLOURS.water;
  ctx.lineWidth = TIBER_WIDTH;
  ctx.stroke();

  // Roads, edged.
  for (const r of ROADS) {
    polyline(ctx, r.points);
    ctx.strokeStyle = MAP_COLOURS.roadEdge;
    ctx.lineWidth = Math.max(r.width, 8) + 6;
    ctx.stroke();
  }
  for (const r of ROADS) {
    polyline(ctx, r.points);
    ctx.strokeStyle = MAP_COLOURS.road;
    ctx.lineWidth = Math.max(r.width, 8);
    ctx.stroke();
  }

  // Every house, as its own block.
  ctx.fillStyle = MAP_COLOURS.house;
  ctx.beginPath();
  for (const b of generateDistricts().buildings) {
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    const hw = b.w / 2;
    const hd = b.d / 2;
    const corner = (u: number, v: number) =>
      [b.x + u * c - v * s, b.z + u * s + v * c] as const;
    const [ax, az] = corner(-hw, -hd);
    ctx.moveTo(ax, az);
    for (const [u, v] of [
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ] as const) {
      const [x, z] = corner(u, v);
      ctx.lineTo(x, z);
    }
    ctx.closePath();
  }
  ctx.fill();

  // Aqueducts, as dashed lines on their arches.
  ctx.setLineDash([18, 10]);
  ctx.strokeStyle = "rgba(107,90,69,0.8)";
  ctx.lineWidth = 6;
  for (const a of AQUEDUCTS) {
    polyline(ctx, a.points);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // The Aurelian Walls.
  ctx.strokeStyle = MAP_COLOURS.wall;
  ctx.lineWidth = 9;
  polyline(ctx, WALL_EAST);
  ctx.stroke();
  polyline(ctx, WALL_TRASTEVERE);
  ctx.stroke();

  // The monuments.
  for (const f of FOOTPRINTS) {
    ctx.save();
    ctx.translate(f.x, f.z);
    ctx.rotate(f.rot);
    ctx.fillStyle =
      f.id === "artifact" || f.id === "vicus" || f.id === "balloon"
        ? "rgba(74,90,60,0.85)"
        : "rgba(181,83,44,0.5)";
    ctx.strokeStyle = "rgba(120,52,24,0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (f.shape === "circle") ctx.arc(0, 0, f.r, 0, Math.PI * 2);
    else ctx.rect(-f.w / 2, -f.d / 2, f.w, f.d);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  painted = canvas;
  return canvas;
}

/** Copy the painted city into a context already transformed to metres. */
export function drawCity(ctx: CanvasRenderingContext2D) {
  ctx.drawImage(
    mapCanvas(),
    BOUNDS.x0,
    BOUNDS.z0,
    BOUNDS.x1 - BOUNDS.x0,
    BOUNDS.z1 - BOUNDS.z0,
  );
}

/** Where a monument is on the ground, for a pin. */
export function landmarkSpot(id: string): { x: number; z: number } | null {
  const f = FOOTPRINTS.find((p) => p.id === id);
  if (f) return { x: f.x, z: f.z };
  const t = LANDMARK_BY_ID.get(id)?.camera?.target;
  return t ? { x: t[0], z: t[2] } : null;
}

/** How near counts as having reached a monument. */
const REACH = 30;

/** The monument the player stands by, if any. */
export function landmarkNear(x: number, z: number): string | null {
  for (const l of LANDMARKS) {
    const f = FOOTPRINTS.find((p) => p.id === l.id);
    if (f) {
      if (footprintDistance(f, x, z) < REACH) return l.id;
      continue;
    }
    const s = landmarkSpot(l.id);
    if (s && Math.hypot(s.x - x, s.z - z) < 140) return l.id;
  }
  return null;
}

/** The name of where the player is: the monument they stand by, or the district. */
export function whereAt(x: number, z: number): string {
  const room = roomIn(x, z);
  if (room)
    return { home: "Your home", church: "The church", mosque: "The mosque" }[
      room
    ];
  if (footprintDistance(VICUS, x, z) < 10) return "New Street, your street";
  if (byPad(x, z, 6)) return "The balloon";
  const near = landmarkNear(x, z);
  if (near) return LANDMARK_BY_ID.get(near)?.english ?? "";
  const art = FOOTPRINTS.find((f) => f.id === "artifact");
  if (art && footprintDistance(art, x, z) < 20) return "Artifact, the museum";
  const { u, v } = toCourse(x, z);
  if (u > -45 && u < 5 && Math.abs(v) < 30) return "The swimming race";
  if (riverDistanceAt(x, z) < TIBER_WIDTH / 2) return "The Tiber";
  if (Math.hypot(x - HORREA.x, z - HORREA.z) < HORREA.r) return "The Emporium";
  for (const g of GARDENS) {
    if (Math.hypot(x - g.x, z - g.z) < g.r) return g.latin;
  }
  let best = "";
  let bestD = Number.POSITIVE_INFINITY;
  for (const h of HILLS) {
    const d = Math.hypot(h.x - x, h.z - z) / Math.max(h.rx, h.rz);
    if (d < 1.4 && d < bestD) {
      bestD = d;
      best = `The ${h.english}`;
    }
  }
  if (best) return best;
  if (x < -1150 && z > -300) return "Trastevere";
  if (z < -500 && x < 200) return "The Campus Martius";
  return "The streets of Rome";
}

export const distanceText = (metres: number) =>
  metres < 1000
    ? `${Math.round(metres)} m`
    : `${(metres / 1000).toFixed(1)} km`;
