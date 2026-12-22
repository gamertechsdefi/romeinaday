/** Plain 2D maths on the ground plane (x east, z south). No three.js. */

export type Pt = readonly [number, number];

/** Small, fast, seedable PRNG. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable integer hash of a grid cell, for per-cell seeds. */
export function hashCell(i: number, j: number, salt = 0) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ salt;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function distanceToSegment(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
) {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz || 1;
  const t = Math.min(1, Math.max(0, ((x - ax) * abx + (z - az) * abz) / len2));
  return Math.hypot(x - (ax + abx * t), z - (az + abz * t));
}

export function distanceToPolyline(
  x: number,
  z: number,
  pts: readonly Pt[],
  closed = false,
) {
  let best = Number.POSITIVE_INFINITY;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = distanceToSegment(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) best = d;
  }
  return best;
}

export function pointInPolygon(x: number, z: number, poly: readonly Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Where segments ab and cd cross, as the parameter along ab, or null. */
export function crossing(a: Pt, b: Pt, c: Pt, d: Pt) {
  const rx = b[0] - a[0];
  const rz = b[1] - a[1];
  const sx = d[0] - c[0];
  const sz = d[1] - c[1];
  const denom = rx * sz - rz * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const qx = c[0] - a[0];
  const qz = c[1] - a[1];
  const t = (qx * sz - qz * sx) / denom;
  const u = (qx * rz - qz * rx) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** Signed area; positive when the points wind counter-clockwise in (x, z). */
export function signedArea(poly: readonly Pt[]) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  }
  return a / 2;
}

/** Rotate a local offset (u along the axis, v across it) into the world. */
export function toWorld(
  cx: number,
  cz: number,
  rot: number,
  u: number,
  v: number,
): [number, number] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [cx + u * c - v * s, cz + u * s + v * c];
}
