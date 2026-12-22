/**
 * Where each landmark sits on the ground, as world-space lines: the outline
 * drawn when it is hovered or selected, and the extent the camera frames.
 */
import { AQUEDUCTS } from "../data/city";
import { FOOTPRINTS, type Footprint } from "../data/footprints";
import { type Pt, toWorld } from "../lib/geo";

export type Outline = {
  lines: { points: Pt[]; closed: boolean }[];
  radius: number;
};

function footprintLine(f: Footprint): Pt[] {
  if (f.shape === "circle") {
    const n = 64;
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [f.x + Math.cos(a) * f.r, f.z + Math.sin(a) * f.r] as Pt;
    });
  }
  const hw = f.w / 2;
  const hd = f.d / 2;
  return (
    [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ] as Pt[]
  ).map(([u, v]) => toWorld(f.x, f.z, f.rot, u, v));
}

/** Half the diagonal of a footprint: how big it looks from a distance. */
export function footprintRadius(f: Footprint) {
  return f.shape === "circle" ? f.r : Math.hypot(f.w, f.d) / 2;
}

const cache = new Map<string, Outline>();

export function outlineOf(id: string): Outline | null {
  const hit = cache.get(id);
  if (hit) return hit;
  let outline: Outline | null = null;
  if (id === "aqueducts") {
    outline = {
      lines: AQUEDUCTS.map((a) => ({ points: a.points, closed: false })),
      radius: 1500,
    };
  } else {
    const f = FOOTPRINTS.find((p) => p.id === id);
    if (f)
      outline = {
        lines: [{ points: footprintLine(f), closed: true }],
        radius: footprintRadius(f),
      };
  }
  if (outline) cache.set(id, outline);
  return outline;
}
