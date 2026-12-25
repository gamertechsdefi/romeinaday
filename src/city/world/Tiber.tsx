"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  type MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  ShaderChunk,
  Vector2,
} from "three";
import { TIBER_WIDTH, WATER_LEVEL } from "../data/layout";
import { tiberCurve } from "./heightfield";

const SAMPLES = 400;
/** Wider than the channel, so the edges tuck under the banks. */
const RIBBON_HALF = TIBER_WIDTH / 2 + 15;
/** Metres covered by one repeat of the ripple texture. */
const TILE = 14;

function buildRibbon() {
  const points = tiberCurve.getSpacedPoints(SAMPLES);
  const positions = new Float32Array(points.length * 2 * 3);
  const uvs = new Float32Array(points.length * 2 * 2);
  const index: number[] = [];
  let along = 0;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    // Perpendicular in the ground plane.
    const nx = -tz / len;
    const nz = tx / len;
    if (i > 0) along += p.distanceTo(points[i - 1]);

    for (let side = 0; side < 2; side++) {
      const k = side === 0 ? -1 : 1;
      const v = i * 2 + side;
      positions[v * 3] = p.x + nx * RIBBON_HALF * k;
      positions[v * 3 + 1] = WATER_LEVEL;
      positions[v * 3 + 2] = p.z + nz * RIBBON_HALF * k;
      uvs[v * 2] = (side * RIBBON_HALF * 2) / TILE;
      uvs[v * 2 + 1] = along / TILE;
    }
    if (i < points.length - 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Tileable ripple normal map, built from whole-period sine waves. */
function buildRipples(size = 128) {
  const waves = [
    [3, 1, 0.0],
    [-2, 4, 1.7],
    [5, -3, 0.6],
    [1, 7, 2.9],
    [-6, -2, 4.1],
  ];
  const height = (i: number, j: number) => {
    let h = 0;
    for (const [a, b, phase] of waves) {
      h +=
        Math.sin(((a * i + b * j) / size) * Math.PI * 2 + phase) /
        Math.hypot(a, b);
    }
    return h;
  };
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const dx = height(i + 1, j) - height(i - 1, j);
      const dy = height(i, j + 1) - height(i, j - 1);
      const nx = -dx * 2;
      const ny = -dy * 2;
      const l = Math.hypot(nx, ny, 1);
      const o = (j * size + i) * 4;
      data[o] = ((nx / l) * 0.5 + 0.5) * 255;
      data[o + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      data[o + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      data[o + 3] = 255;
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  // DataTexture defaults to nearest-neighbour with no mipmaps: shimmers at a distance.
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

const NORMAL_SCALE = new Vector2(0.16, 0.16);

/**
 * Two sizes of wave crossing each other, so that no pattern repeats to the
 * eye, and clear, dark water looking down where the shallows show less sky.
 */
function waves(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <normal_fragment_maps>",
    ShaderChunk.normal_fragment_maps.replace(
      "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",
      `vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
      mapN += texture2D( normalMap, vNormalMapUv.yx * vec2(0.23, -0.31) ).xyz * 2.0 - 1.0;
      mapN = normalize(mapN);`,
    ),
  );
}

export default function Tiber() {
  const geometry = useMemo(buildRibbon, []);
  const ripples = useMemo(() => buildRipples(), []);
  const material = useRef<MeshStandardMaterial>(null);

  // The current runs north to south: slide the ripples downstream.
  useFrame((_, delta) => {
    const map = material.current?.normalMap;
    if (map) map.offset.y -= delta * 0.09;
  });

  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial
        ref={material}
        onBeforeCompile={waves}
        color="#465038"
        roughness={0.1}
        metalness={0.05}
        normalMap={ripples}
        normalScale={NORMAL_SCALE}
      />
    </mesh>
  );
}
