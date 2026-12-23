/**
 * The ordinary city: tens of thousands of insulae, domus, warehouses and
 * gardens, generated deterministically from the land and the city plan.
 *
 * The plan is a grid of cells. Each cell becomes one block, turned to follow
 * a slowly varying street direction, shrunk to leave lanes around it, and
 * split into lots. Each lot gets a building suited to its quarter: tall
 * insulae in the valleys and the centre, atrium houses on the hills,
 * warehouses at the river port, villas and tombs outside the walls.
 */
import { AQUEDUCTS, gardenFactor, HORREA, ROADS } from "../data/city";
import { FOOTPRINTS, insideFootprint } from "../data/footprints";
import { TIBER_WIDTH } from "../data/layout";
import { distanceToPolyline, hashCell, mulberry32, toWorld } from "../lib/geo";
import {
  groundAt,
  hilliness,
  riverDistanceAt,
  smoothstep,
} from "../world/heightfield";
import { distanceToWall, insideWalls } from "../world/wallPath";

export type Building = {
  x: number;
  z: number;
  /** Size along the building's axis, and across it. */
  w: number;
  d: number;
  rot: number;
  bottom: number;
  top: number;
  /** Palette indices. roof = -1 for a flat terrace. */
  wall: number;
  roof: number;
  /** 0..1, for per-building tint. */
  shade: number;
};

export type Tree = {
  x: number;
  z: number;
  y: number;
  kind: "pine" | "cypress";
  size: number;
};

/** Distance between block centres. */
export const CELL = 64;
/** Generate this far from the Forum. */
const EXTENT = 4300;
/** Height of one storey. */
export const STOREY = 3.1;
const RIVER_CLEAR = TIBER_WIDTH / 2 + 12;

export const WALL_PALETTE = [
  "#d2b48c", // ochre plaster
  "#c49a72", // warm stucco
  "#b9825c", // brick
  "#ddc8a4", // lime wash
  "#a96f50", // dark brick
  "#cba580", // sand
  "#e3d3b5", // pale plaster
];
export const ROOF_PALETTE = [
  "#b0553a",
  "#a24a32",
  "#bf6644",
  "#9a4a34",
  "#b86a4c",
];

/** The slowly turning grain of the streets. */
function streetGrain(x: number, z: number) {
  return (
    0.35 * Math.sin(x * 0.0009 + 0.7) * Math.cos(z * 0.0011 - 0.3) +
    0.2 * Math.sin((x - z) * 0.0017)
  );
}

function roadClearance(x: number, z: number) {
  let best = Number.POSITIVE_INFINITY;
  for (const r of ROADS) {
    best = Math.min(best, distanceToPolyline(x, z, r.points) - r.width / 2);
  }
  return best;
}

function slopeAt(x: number, z: number) {
  const dx = groundAt(x + 8, z) - groundAt(x - 8, z);
  const dz = groundAt(x, z + 8) - groundAt(x, z - 8);
  return Math.hypot(dx, dz) / 16;
}

type Lot = { u: number; v: number; w: number; d: number };

/** Split a rectangle into lots no bigger than `max`, with the odd alley. */
function split(lot: Lot, max: number, rng: () => number, out: Lot[]) {
  const long = Math.max(lot.w, lot.d);
  if (long <= max || long < 14) {
    out.push(lot);
    return;
  }
  const t = 0.35 + rng() * 0.3;
  const alley = rng() < 0.22 ? 3 : 0;
  if (lot.w >= lot.d) {
    const a = lot.w * t - alley / 2;
    const b = lot.w - a - alley;
    split(
      { u: lot.u - lot.w / 2 + a / 2, v: lot.v, w: a, d: lot.d },
      max,
      rng,
      out,
    );
    split(
      { u: lot.u + lot.w / 2 - b / 2, v: lot.v, w: b, d: lot.d },
      max,
      rng,
      out,
    );
  } else {
    const a = lot.d * t - alley / 2;
    const b = lot.d - a - alley;
    split(
      { u: lot.u, v: lot.v - lot.d / 2 + a / 2, w: lot.w, d: a },
      max,
      rng,
      out,
    );
    split(
      { u: lot.u, v: lot.v + lot.d / 2 - b / 2, w: lot.w, d: b },
      max,
      rng,
      out,
    );
  }
}

let made: ReturnType<typeof makeDistricts> | null = null;

/** The city's houses and trees: made once, then shared (read only). */
export function generateDistricts() {
  made ??= makeDistricts();
  return made;
}

function makeDistricts() {
  const buildings: Building[] = [];
  const trees: Tree[] = [];

  const clear = (x: number, z: number, radius: number) => {
    if (riverDistanceAt(x, z) < RIVER_CLEAR + radius) return false;
    if (roadClearance(x, z) < 2 + radius * 0.8) return false;
    if (distanceToWall(x, z) < 7 + radius) return false;
    for (const a of AQUEDUCTS) {
      if (distanceToPolyline(x, z, a.points) < 5 + radius * 0.8) return false;
    }
    for (const f of FOOTPRINTS)
      if (insideFootprint(f, x, z, radius * 0.7)) return false;
    return true;
  };

  const addTree = (x: number, z: number, rng: () => number, cypress = 0.4) => {
    if (!clear(x, z, 3)) return;
    const kind = rng() < cypress ? "cypress" : "pine";
    trees.push({
      x,
      z,
      y: groundAt(x, z),
      kind,
      size: kind === "pine" ? 0.8 + rng() * 0.5 : 0.8 + rng() * 0.6,
    });
  };

  /** One building, an oriented box in block coordinates. */
  const addBox = (
    cx: number,
    cz: number,
    rot: number,
    u: number,
    v: number,
    w: number,
    d: number,
    height: number,
    wall: number,
    roof: number,
    shade: number,
  ) => {
    if (w < 4 || d < 4) return false;
    const [x, z] = toWorld(cx, cz, rot, u, v);
    if (!clear(x, z, Math.hypot(w, d) / 2)) return false;
    let low = Number.POSITIVE_INFINITY;
    let high = Number.NEGATIVE_INFINITY;
    for (const [su, sv] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const [px, pz] = toWorld(x, z, rot, (su * w) / 2, (sv * d) / 2);
      const g = groundAt(px, pz);
      low = Math.min(low, g);
      high = Math.max(high, g);
    }
    // Too steep to build on: the scarps left by levelled monument sites.
    if (high - low > 5) return false;
    buildings.push({
      x,
      z,
      w,
      d,
      rot,
      bottom: low - 1.5,
      top: groundAt(x, z) + height,
      wall,
      roof,
      shade,
    });
    return true;
  };

  /** Four wings round an open court: big insulae, domus, horrea, villas. */
  const addCourt = (
    cx: number,
    cz: number,
    rot: number,
    lot: Lot,
    wing: number,
    height: number,
    wall: number,
    roof: number,
    shade: number,
    rng: () => number,
  ) => {
    const { u, v, w, d } = lot;
    addBox(
      cx,
      cz,
      rot,
      u,
      v - d / 2 + wing / 2,
      w,
      wing,
      height,
      wall,
      roof,
      shade,
    );
    addBox(
      cx,
      cz,
      rot,
      u,
      v + d / 2 - wing / 2,
      w,
      wing,
      height,
      wall,
      roof,
      shade,
    );
    const inner = d - wing * 2;
    if (inner > 4) {
      // Side wings run across the lot: give them their own axis.
      const side = rot + Math.PI / 2;
      for (const s of [-1, 1]) {
        const [x, z] = toWorld(cx, cz, rot, u + s * (w / 2 - wing / 2), v);
        addBox(x, z, side, 0, 0, inner, wing, height, wall, roof, shade);
      }
      // A tree or two in the court.
      if (rng() < 0.7 && w - wing * 2 > 6) {
        const [x, z] = toWorld(cx, cz, rot, u, v);
        addTree(x, z, rng, 0.8);
      }
    }
  };

  const cells = Math.ceil(EXTENT / CELL);
  for (let iz = -cells; iz <= cells; iz++) {
    for (let ix = -cells; ix <= cells; ix++) {
      const rng = mulberry32(hashCell(ix, iz, 7));
      const cx = ix * CELL + (rng() - 0.5) * 8;
      const cz = iz * CELL + (rng() - 0.5) * 8;
      if (Math.hypot(cx, cz) > EXTENT) continue;
      if (riverDistanceAt(cx, cz) < RIVER_CLEAR) continue;

      const inside = insideWalls(cx, cz);
      const garden = gardenFactor(cx, cz);
      const hills = hilliness(cx, cz);
      const steep = slopeAt(cx, cz) > 0.42;

      // How built-up this cell is.
      let density: number;
      if (inside) {
        density = 0.97 - garden * 0.85;
      } else {
        const out = distanceToWall(cx, cz);
        // Suburbs: villas and tombs thin out away from the walls, except
        // along the consular roads.
        const byRoad = roadClearance(cx, cz) < 45 ? 0.3 : 0;
        density =
          Math.max(0.3 * (1 - smoothstep(0, 450, out)), byRoad) *
          (1 - smoothstep(1400, 3200, out));
      }

      if (steep || rng() > density) {
        // Unbuilt: gardens are thick with pines, open country has a few.
        const count =
          garden > 0.3
            ? 4 + Math.floor(rng() * 6)
            : steep
              ? 2 + Math.floor(rng() * 3)
              : rng() < 0.35
                ? 1 + Math.floor(rng() * 2)
                : 0;
        for (let t = 0; t < count; t++) {
          addTree(cx + (rng() - 0.5) * CELL, cz + (rng() - 0.5) * CELL, rng);
        }
        continue;
      }

      const rot = streetGrain(cx, cz) + (rng() - 0.5) * 0.1;
      const fit = CELL / (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)));
      const lane = inside ? 4 + rng() * 3 : 10;
      const size = fit - lane;

      const port =
        inside && Math.hypot(cx - HORREA.x, cz - HORREA.z) < HORREA.r;
      const centre = 1 - smoothstep(500, 2600, Math.hypot(cx - 250, cz + 100));
      const domusChance = inside ? 0.06 + hills * 0.55 + garden * 0.5 : 0.75;

      const lots: Lot[] = [];
      const max = port ? 48 : inside ? (hills > 0.5 ? 38 : 30) : 44;
      split(
        {
          u: 0,
          v: 0,
          w: size * (0.9 + rng() * 0.1),
          d: size * (0.9 + rng() * 0.1),
        },
        max,
        rng,
        lots,
      );

      for (const lot of lots) {
        const r = rng();
        const shade = rng();
        const wall = Math.floor(rng() * WALL_PALETTE.length);
        const roof =
          rng() < (inside ? 0.85 : 0.95)
            ? Math.floor(rng() * ROOF_PALETTE.length)
            : -1;
        const small = Math.min(lot.w, lot.d);
        // Set back a little from the lot line.
        const pad = 0.6 + rng() * 1.2;
        const inner = { ...lot, w: lot.w - pad, d: lot.d - pad };

        if (!inside && r < 0.45) {
          // Fields and orchards.
          if (rng() < 0.6) addTree(...toWorld(cx, cz, rot, lot.u, lot.v), rng);
          continue;
        }
        if (inside && r < 0.04) {
          // A small square with a tree.
          addTree(...toWorld(cx, cz, rot, lot.u, lot.v), rng, 0.3);
          continue;
        }

        if (port) {
          const h = 7 + rng() * 4;
          if (small >= 30)
            addCourt(cx, cz, rot, inner, 10, h, 2, roof, shade, rng);
          else
            addBox(
              cx,
              cz,
              rot,
              inner.u,
              inner.v,
              inner.w,
              inner.d,
              h,
              2,
              roof,
              shade,
            );
        } else if (rng() < domusChance && small >= 18) {
          // Atrium house, or a villa beyond the walls: low, round a court.
          const h = 4.5 + rng() * 3.5;
          const plaster = [0, 3, 6, 5][Math.floor(rng() * 4)];
          addCourt(
            cx,
            cz,
            rot,
            inner,
            6 + rng() * 2,
            h,
            plaster,
            roof,
            shade,
            rng,
          );
        } else {
          const storeys = Math.max(
            2,
            Math.min(7, Math.round(2 + rng() * 2 + centre * 3 - hills * 1.5)),
          );
          const h = storeys * STOREY + rng() * 1.5;
          if (small >= 26 && rng() < 0.35) {
            addCourt(
              cx,
              cz,
              rot,
              inner,
              9 + rng() * 3,
              h,
              wall,
              roof,
              shade,
              rng,
            );
          } else {
            addBox(
              cx,
              cz,
              rot,
              inner.u,
              inner.v,
              inner.w,
              inner.d,
              h,
              wall,
              roof,
              shade,
            );
          }
        }
      }
    }
  }

  return { buildings, trees };
}
