"use client";

import { useEffect, useMemo } from "react";
import {
  type BufferGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  type InstancedMesh,
  LatheGeometry,
  MeshStandardMaterial,
  type Object3D,
  Vector2,
} from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hipRoof, instanced, standingBox } from "../lib/instancing";
import { markSolid } from "../walk/solid";
import { paintContact } from "../world/contact";
import { LAMPS } from "../world/sun";
import { patternTexture, surfaced } from "../world/surface";
import {
  generateDistricts,
  ROOF_PALETTE,
  STOREY,
  WALL_PALETTE,
} from "./generateDistricts";

const walls = WALL_PALETTE.map((c) => new Color(c));
const roofs = ROOF_PALETTE.map((c) => new Color(c));
const PINE = new Color("#56653a");
const CYPRESS = new Color("#3d4c2d");
const TRUNK = new Color("#5c4a36");

/**
 * The face of a house, drawn in the shader on plain boxes, so it costs no
 * geometry: windows set back in the wall, some shuttered, sills, doors and
 * open shops along the street, brick showing where the plaster has fallen,
 * splashes at the foot and shade under the eaves. Storeys are counted down
 * from the eaves and windows spaced evenly along each wall, so none is ever
 * cut off at a corner. Far off, where single windows would only shimmer, they
 * fade into the wall. At dusk a lamp is lit behind some of them.
 */
const HOUSE_HEAD = `
uniform float uLamps;
uniform sampler2D uBrick;
float houseLamp;
float houseHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/** 1 inside a rectangle, its edge softened over a pixel. */
float houseBox(vec2 p, vec2 lo, vec2 hi, float px) {
  vec2 a = smoothstep(lo - px, lo + px, p) * (1.0 - smoothstep(hi - px, hi + px, p));
  return a.x * a.y;
}`;
const HOUSE = `
houseLamp = 0.0;
if (abs(sNor.y) < 0.5) {
  float run = sSide ? sDims.z : sDims.x;
  float along = sSide ? sPos.z : sPos.x;
  float down = sDims.y - sPos.y;
  float foot = sPos.y - 1.5; // walls start a metre and a half underground
  float px = 0.7 * max(length(sPx), length(sPy));
  float fade = 1.0 - smoothstep(0.2, 0.7, px);

  // Two of the wall colours are bare brick, told by how red they are. On
  // the plastered ones it shows through in places, most near the ground.
  float brick = smoothstep(3.7, 4.1, vColor.r / max(vColor.b, 0.001));
  float lost = smoothstep(0.62, 0.65, sBroad.b + 0.1 * (sTex.b - 0.5) + 0.07 * exp(-max(foot, 0.0) * 0.4));
  float bare = max(brick, lost);
  if (bare > 0.003 && fade > 0.0) {
    vec3 course = textureGrad(uBrick, sUv / 2.4, sDx / 2.4, sDy / 2.4).rgb;
    vec3 clay = mix(vec3(0.33, 0.145, 0.082), diffuseColor.rgb, brick);
    diffuseColor.rgb = mix(diffuseColor.rgb, clay * course.b * 2.0, bare);
    sGrad = mix(sGrad, sSlope(course), bare);
  }
  // Splashed and trodden at the foot, shaded and streaked under the eaves.
  diffuseColor.rgb *= 1.0 - 0.3 * exp(-max(foot, 0.0) * 1.6) * (0.6 + sTex.b);
  diffuseColor.rgb *= 1.0 - 0.38 * exp(-down * 2.2);

  float bays = max(1.0, floor(run / 3.4));
  float wide = run / bays;
  float h = (along / run + 0.5) * bays;
  float r = down / ${STOREY.toFixed(2)};
  vec2 cell = vec2(floor(h) + (sNor.x + sNor.z > 0.0 ? 40.0 : 0.0) + (sSide ? 80.0 : 0.0), floor(r));
  vec2 house = floor(sDims.xz * 7.0);
  float dice = houseHash(cell + house);
  vec2 at = vec2((fract(h) - 0.5) * wide, fract(r) * ${STOREY.toFixed(2)});
  float half_ = 0.42 + 0.14 * houseHash(house);
  vec2 lo = vec2(-half_, 0.85);
  vec2 hi = vec2(half_, 2.1);

  // On the street some bays are a door, some a shop open to the pavement.
  float bay = houseHash(vec2(cell.x, 7.0) + house);
  float street = step(foot, 3.3) * step(3.4, sDims.y - 1.5);
  bool door = bay < 0.16;
  bool shop = bay > 0.74;
  if (street > 0.5) {
    if (door || shop) {
      at.y = 2.6 - foot;
      lo = vec2(door ? -0.65 : -1.15, 0.0);
      hi = vec2(door ? 0.65 : 1.15, 9.0);
    }
  } else door = shop = false;
  // A storey cut by the ground has no window in it.
  float whole = (door || shop) ? 1.0 : step(1.0, sDims.y - 1.5 - (floor(r) * ${STOREY.toFixed(2)} + 2.1));

  // Look into the depth of the wall along the line of sight.
  vec2 sight = vec2(sSide ? sEye.z : sEye.x, sEye.y) / max(abs(sSide ? sEye.x : sEye.z), 0.001);
  vec2 deep = at + clamp(vec2(-sight.x, sight.y), -4.0, 4.0) * 0.24;
  float open = houseBox(at, lo, hi, px) * whole * fade;
  float back = houseBox(deep, lo, hi, px);
  bool shut = door || (!shop && dice < 0.34);
  vec3 plank = vec3(0.115, 0.06, 0.03) * (0.75 + 0.5 * houseHash(house + cell.x)) * (0.82 + 0.18 * step(0.12, fract(deep.x * 5.5)));
  vec3 within = shut ? plank : vec3(0.022, 0.017, 0.013) * (shop ? 1.8 : 1.0);
  vec3 reveal = diffuseColor.rgb * 0.62;

  // Stone round the opening, a sill under it with its shadow, open shutters.
  float trim = houseBox(at, lo - 0.13, hi + 0.13, px) * whole * fade - open;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.45, 0.34) * sTone, trim * 0.6);
  if (!door && !shop) {
    float sill = houseBox(at, vec2(lo.x - 0.18, hi.y + 0.02), vec2(hi.x + 0.18, hi.y + 0.14), px) * whole * fade;
    float under = houseBox(at, vec2(lo.x - 0.18, hi.y + 0.14), vec2(hi.x + 0.18, hi.y + 0.27), px) * whole * fade;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.49, 0.38), sill);
    diffuseColor.rgb *= 1.0 - 0.42 * under;
    if (dice > 0.72) {
      float leaf = houseBox(vec2(abs(at.x), at.y), vec2(half_ + 0.02, lo.y), vec2(half_ * 1.95, hi.y), px) * whole * fade;
      diffuseColor.rgb = mix(diffuseColor.rgb, plank * 1.5, leaf);
      sGrad *= 1.0 - leaf;
    }
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(reveal, within, back), open);
  sGrad *= 1.0 - open;
  // From far away: as dark as its windows make it, taken together.
  diffuseColor.rgb *= 1.0 - 0.1 * (1.0 - fade);
  float lit = step(0.64, houseHash((shop ? vec2(cell.x, 99.0) : cell) + house + 3.0)) * (shut ? 0.0 : 1.0);
  houseLamp = mix(0.07, open * back * lit * (shop ? 0.45 : mix(1.0, 0.55, smoothstep(lo.y, hi.y, deep.y))), fade);
}`;

/**
 * Each kind of instance is split into tiles about 2 km across, so the
 * renderer can skip whole tiles that are off screen, or outside the shadow
 * map when close up. A single instanced mesh for the whole city is always
 * drawn in full, twice (once more for shadows).
 */
const TILE = 2150;

function tiled<T extends { x: number; z: number }>(
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  items: T[],
  place: (item: T, o: Object3D, color: Color, index: number) => void,
  scratch: Color,
) {
  const byTile = new Map<string, T[]>();
  for (const item of items) {
    const key = `${Math.floor(item.x / TILE)},${Math.floor(item.z / TILE)}`;
    const list = byTile.get(key);
    if (list) list.push(item);
    else byTile.set(key, [item]);
  }
  return [...byTile.values()].map((list) =>
    instanced(geometry, material, list, place, scratch),
  );
}

/** Push a crown in and out a little, and round off its faces. */
function lumpy(source: BufferGeometry, by: number) {
  source.deleteAttribute("uv");
  source.deleteAttribute("normal");
  const g = mergeVertices(source, 1e-3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + by * Math.sin(p.getX(i) * 5.1 + p.getZ(i) * 7.3 + i * 2.4);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

function build() {
  const started = performance.now();
  const { buildings, trees } = generateDistricts();
  const ms = Math.round(performance.now() - started);
  const scratch = new Color();
  paintContact(buildings);

  const body = tiled(
    standingBox(0.68),
    surfaced(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), {
      pattern: "plaster",
      weather: 0.3,
      extra: {
        key: "house",
        head: HOUSE_HEAD,
        colour: HOUSE,
        glow: "totalEmissiveRadiance += vec3(1.0, 0.55, 0.22) * houseLamp * uLamps * 2.4;",
        uniforms: {
          uLamps: LAMPS,
          uBrick: { value: patternTexture("brick") },
        },
      },
    }),
    buildings,
    (b, o, c) => {
      o.position.set(b.x, b.bottom, b.z);
      o.rotation.y = -b.rot;
      o.scale.set(b.w, b.top - b.bottom, b.d);
      c.copy(walls[b.wall]).multiplyScalar(0.9 + b.shade * 0.18);
    },
    scratch,
  );

  const roofed = buildings.filter((b) => b.roof >= 0);
  const roof = tiled(
    hipRoof(),
    surfaced(new MeshStandardMaterial({ roughness: 0.8 }), {
      pattern: "tegulae",
      lie: "roof",
      weather: 0.4,
    }),
    roofed,
    (b, o, c) => {
      // Ridge along the longer side.
      const turn = b.d > b.w;
      const w = (turn ? b.d : b.w) + 0.8;
      const d = (turn ? b.w : b.d) + 0.8;
      o.position.set(b.x, b.top, b.z);
      o.rotation.y = -(b.rot + (turn ? Math.PI / 2 : 0));
      o.scale.set(w, Math.min(0.22 * d, 5), d);
      c.copy(roofs[b.roof]).multiplyScalar(0.88 + b.shade * 0.2);
    },
    scratch,
  );

  const pines = trees.filter((t) => t.kind === "pine");
  const cypresses = trees.filter((t) => t.kind === "cypress");

  const trunkGeo = new CylinderGeometry(0.5, 0.7, 1, 5);
  trunkGeo.translate(0, 0.5, 0);
  const trunks = tiled(
    trunkGeo,
    new MeshStandardMaterial({ roughness: 1 }),
    pines,
    (t, o, c) => {
      o.position.set(t.x, t.y, t.z);
      o.scale.set(t.size, 11 * t.size, t.size);
      c.copy(TRUNK);
    },
    scratch,
  );

  // Umbrella pines: a broad, flat, lumpy crown on a tall bare trunk. Few
  // faces, as there are thousands of them; the leaves are in the surface.
  const crownGeo = lumpy(new IcosahedronGeometry(1, 1), 0.2);
  const crowns = tiled(
    crownGeo,
    surfaced(new MeshStandardMaterial({ roughness: 1 }), {
      pattern: "leaves",
    }),
    pines,
    (t, o, c, i) => {
      o.position.set(t.x, t.y + 12 * t.size, t.z);
      o.scale.set(7 * t.size, 2.6 * t.size, 7 * t.size);
      o.rotation.y = i;
      c.copy(PINE).multiplyScalar(0.9 + (i % 7) * 0.03);
    },
    scratch,
  );

  // Cypresses: a flame, broadest a third of the way up.
  const coneGeo = lumpy(
    new LatheGeometry(
      [
        [0.25, 0],
        [0.85, 0.12],
        [1, 0.34],
        [0.7, 0.7],
        [0, 1],
      ].map(([x, y]) => new Vector2(x, y)),
      7,
    ),
    0.12,
  );
  const cones = tiled(
    coneGeo,
    surfaced(new MeshStandardMaterial({ roughness: 1 }), {
      pattern: "leaves",
    }),
    cypresses,
    (t, o, c, i) => {
      o.position.set(t.x, t.y, t.z);
      o.scale.set(1.8 * t.size, 15 * t.size, 1.8 * t.size);
      c.copy(CYPRESS).multiplyScalar(0.9 + (i % 5) * 0.04);
    },
    scratch,
  );

  // Trunks are too thin for their shadows to show.
  for (const t of trunks) t.castShadow = false;
  // In the streets, walls and trunks are bumped into (see walk/physics).
  // Roofs and crowns are out of reach.
  for (const m of [...body, ...trunks]) markSolid(m);

  return {
    meshes: [...body, ...roof, ...trunks, ...crowns, ...cones],
    counts: { buildings: buildings.length, trees: trees.length, ms },
  };
}

/** Tiles of one kind share their geometry and material: disposing twice is harmless. */
function dispose(m: InstancedMesh) {
  m.geometry.dispose();
  (m.material as MeshStandardMaterial).dispose();
  m.dispose();
}

/** Every ordinary building and garden tree in the city. */
export default function Districts() {
  const built = useMemo(build, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.info("districts", {
        ...built.counts,
        meshes: built.meshes.length,
      });
    }
    return () => {
      for (const m of built.meshes) dispose(m);
    };
  }, [built]);

  return built.meshes.map((m) => <primitive key={m.uuid} object={m} />);
}
