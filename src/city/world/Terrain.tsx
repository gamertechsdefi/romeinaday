"use client";

import { useMemo } from "react";
import {
  BufferAttribute,
  Color,
  MeshStandardMaterial,
  PlaneGeometry,
} from "three";
import { gardenFactor } from "../data/city";
import { TIBER_WIDTH, WORLD_SIZE } from "../data/layout";
import {
  EDGE_HEIGHT,
  GRID_SEGMENTS,
  groundGrid,
  smoothstep,
  undulation,
} from "./heightfield";
import { surfaced } from "./surface";

/** How far the plain beyond the square runs, so the horizon is never a hard edge. */
const PLAIN_SIZE = 60000;

// Palette, sRGB. Color converts to linear on construction.
const DUST = new Color("#bba57c"); // trodden valley earth
const GRASS = new Color("#8d935d"); // hill gardens and pasture
const GARDEN = new Color("#7c8a4c"); // watered estate gardens
const CAMPAGNA = new Color("#98a266"); // open country beyond the walls
const MUD = new Color("#7d6c4f"); // river banks

function buildTerrain() {
  const geometry = new PlaneGeometry(
    WORLD_SIZE,
    WORLD_SIZE,
    GRID_SEGMENTS,
    GRID_SEGMENTS,
  );
  geometry.rotateX(-Math.PI / 2);

  const { heights, river, edge } = groundGrid();
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const c = new Color();
  const half = TIBER_WIDTH / 2;

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = heights[i];
    const r = river[i];
    const e = edge[i];
    position.setY(i, y);

    // Earth in the valleys, green on the hills, gardens and open country.
    const hilliness = smoothstep(10, 50, y - smoothstep(300, 3000, r) * 8);
    const country = smoothstep(2600, 4200, Math.hypot(x, z));
    c.copy(DUST).lerp(GRASS, hilliness * 0.85);
    c.lerp(GARDEN, gardenFactor(x, z) * 0.9);
    c.lerp(CAMPAGNA, country * 0.8);
    c.lerp(MUD, smoothstep(half + 70, half + 5, r));
    c.lerp(CAMPAGNA, e);
    // A little mottling so it doesn't read as flat paint.
    const mottle = 1 + undulation(x * 3.1, z * 2.7) * 0.025 * (1 - e);
    colors[i * 3] = c.r * mottle;
    colors[i * 3 + 1] = c.g * mottle;
    colors[i * 3 + 2] = c.b * mottle;
  }

  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Four flat strips framing the modelled square out to the horizon. */
const PLAIN_STRIPS = (() => {
  const inner = WORLD_SIZE / 2;
  const outer = PLAIN_SIZE / 2;
  const mid = (inner + outer) / 2;
  const depth = outer - inner;
  // [centre x, centre z, width x, depth z]
  return [
    [0, -mid, PLAIN_SIZE, depth],
    [0, mid, PLAIN_SIZE, depth],
    [-mid, 0, depth, WORLD_SIZE],
    [mid, 0, depth, WORLD_SIZE],
  ] as const;
})();

export default function Terrain() {
  const geometry = useMemo(buildTerrain, []);
  const earth = useMemo(
    () =>
      surfaced(
        new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
        {
          pattern: "earth",
          lie: "flat",
          ground: true,
          weather: 0.35,
        },
      ),
    [],
  );
  return (
    <>
      {/* Solid: walked on in the streets (see walk/physics). */}
      <mesh
        geometry={geometry}
        material={earth}
        receiveShadow
        castShadow
        userData={{ solid: true }}
      />
      {PLAIN_STRIPS.map(([x, z, w, d]) => (
        <mesh
          key={`${x},${z}`}
          position={[x, EDGE_HEIGHT, z]}
          rotation-x={-Math.PI / 2}
          receiveShadow
        >
          <planeGeometry args={[w, d]} />
          <meshStandardMaterial color={CAMPAGNA} roughness={0.95} />
        </mesh>
      ))}
    </>
  );
}
