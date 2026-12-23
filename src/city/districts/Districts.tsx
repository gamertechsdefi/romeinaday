"use client";

import { useEffect, useMemo } from "react";
import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  type InstancedMesh,
  MeshStandardMaterial,
  type Object3D,
} from "three";
import { hipRoof, instanced, standingBox } from "../lib/instancing";
import { markSolid } from "../walk/solid";
import { LAMPS } from "../world/sun";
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
 * Rows of dark windows on the walls, one per storey, drawn in the shader from
 * world position: no extra geometry. They fade out with distance, where they
 * would only shimmer. At dusk an oil lamp is lit behind some of them; far
 * off, where single windows are gone, the walls take their average glow.
 */
function withWindows(material: MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLamps = LAMPS;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vCityPos;\nvarying vec3 vCityNormal;",
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vCityPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vCityNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vCityPos;\nvarying vec3 vCityNormal;\nuniform float uLamps;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float cityLamp = 0.0;
        if (abs(vCityNormal.y) < 0.5) {
          vec2 across = normalize(vec2(-vCityNormal.z, vCityNormal.x));
          float h = dot(vCityPos.xz, across) / 3.6;
          float y = vCityPos.y / ${STOREY.toFixed(2)};
          float col = fract(h);
          float row = fract(y);
          float pane = step(0.38, col) * step(col, 0.64) * step(0.4, row) * step(row, 0.78);
          float fade = 1.0 - smoothstep(0.12, 0.45, max(fwidth(h), fwidth(y)));
          diffuseColor.rgb *= 1.0 - 0.5 * pane * fade;
          float lit = step(0.64, fract(sin(dot(floor(vec2(h, y)), vec2(12.9898, 78.233))) * 43758.5453));
          cityLamp = mix(0.07, pane * lit, fade) * step(0.5, y);
        }`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.55, 0.22) * cityLamp * uLamps * 2.4;`,
      );
  };
  material.customProgramCacheKey = () => "roman-windows";
  return material;
}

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

function build() {
  const started = performance.now();
  const { buildings, trees } = generateDistricts();
  const ms = Math.round(performance.now() - started);
  const scratch = new Color();

  const body = tiled(
    standingBox(0.68),
    withWindows(
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    ),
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
    new MeshStandardMaterial({ roughness: 0.75 }),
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

  // Umbrella pines: a broad, flat crown on a tall bare trunk. Twenty faces
  // read as a crown from any distance; there are thousands of them.
  const crownGeo = new IcosahedronGeometry(1, 0);
  const crowns = tiled(
    crownGeo,
    new MeshStandardMaterial({ roughness: 0.95, flatShading: true }),
    pines,
    (t, o, c, i) => {
      o.position.set(t.x, t.y + 12 * t.size, t.z);
      o.scale.set(7 * t.size, 2.6 * t.size, 7 * t.size);
      o.rotation.y = i;
      c.copy(PINE).multiplyScalar(0.9 + (i % 7) * 0.03);
    },
    scratch,
  );

  const coneGeo = new ConeGeometry(1, 1, 6);
  coneGeo.translate(0, 0.5, 0);
  const cones = tiled(
    coneGeo,
    new MeshStandardMaterial({ roughness: 0.95, flatShading: true }),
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
