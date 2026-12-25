"use client";

import { useEffect, useMemo } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  MeshStandardMaterial,
} from "three";
import { ROADS } from "../data/city";
import { TIBER_WIDTH, WATER_LEVEL } from "../data/layout";
import { instanced, standingBox } from "../lib/instancing";
import { groundAt, RIVER_BED, riverDistanceAt } from "./heightfield";
import { surfaced } from "./surface";

/** Metres between road samples. */
const STEP = 10;
/** Bridge decks stand this high above the water. */
const DECK = WATER_LEVEL + 8;
const LIFT = 0.35;

type Sample = {
  x: number;
  z: number;
  y: number;
  nx: number;
  nz: number;
  bridge: boolean;
};

function sampleRoad(points: readonly (readonly [number, number])[]) {
  const out: Sample[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len / STEP));
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    for (let k = 0; k < n + (i === points.length - 2 ? 1 : 0); k++) {
      const x = ax + (ux * (k * len)) / n;
      const z = az + (uz * (k * len)) / n;
      const wet = riverDistanceAt(x, z) < TIBER_WIDTH / 2 + 14;
      out.push({
        x,
        z,
        y: wet ? Math.max(DECK, groundAt(x, z) + LIFT) : groundAt(x, z) + LIFT,
        nx: -uz,
        nz: ux,
        bridge: wet,
      });
    }
  }
  return out;
}

function build() {
  const positions: number[] = [];
  const index: number[] = [];
  /** Deck slabs and piers, as oriented boxes. */
  const parts: {
    x: number;
    z: number;
    rot: number;
    len: number;
    w: number;
    bottom: number;
    top: number;
  }[] = [];

  for (const road of ROADS) {
    const s = sampleRoad(road.points);
    const half = road.width / 2;
    const base = positions.length / 3;
    for (const p of s) {
      positions.push(p.x - p.nx * half, p.y, p.z - p.nz * half);
      positions.push(p.x + p.nx * half, p.y, p.z + p.nz * half);
    }
    for (let i = 0; i < s.length - 1; i++) {
      const a = base + i * 2;
      // Two triangles per step, wound to face up.
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      const p = s[i];
      const q = s[i + 1];
      if (p.bridge || q.bridge) {
        const rot = Math.atan2(q.z - p.z, q.x - p.x);
        parts.push({
          x: (p.x + q.x) / 2,
          z: (p.z + q.z) / 2,
          rot,
          len: Math.hypot(q.x - p.x, q.z - p.z) + 0.5,
          w: road.width + 3,
          bottom: DECK - 2.5,
          top: DECK + 0.2,
        });
        if (i % 3 === 0 && p.bridge) {
          parts.push({
            x: p.x,
            z: p.z,
            rot,
            len: 5,
            w: road.width + 3,
            bottom: RIVER_BED - 1,
            top: DECK - 2,
          });
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const paving = surfaced(
    new MeshStandardMaterial({
      color: "#8f887a",
      roughness: 0.85,
      // Roads hug the ground: win the depth test against it.
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
    { pattern: "basalt", lie: "flat", ground: true },
  );

  const stone = surfaced(
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
    }),
    { pattern: "ashlar" },
  );
  const travertine = new Color("#cbbfa5");
  const box = standingBox(0.8);
  const bridgeParts = instanced(
    box,
    stone,
    parts,
    (b, o, c) => {
      o.position.set(b.x, b.bottom, b.z);
      o.rotation.y = -b.rot;
      o.scale.set(b.len, b.top - b.bottom, b.w);
      c.copy(travertine);
    },
    new Color(),
  );

  return { geometry, paving, bridgeParts };
}

/** The consular roads, with stone bridges where they cross the Tiber. */
export default function Roads() {
  const built = useMemo(build, []);

  useEffect(
    () => () => {
      built.geometry.dispose();
      built.paving.dispose();
      built.bridgeParts.geometry.dispose();
      (built.bridgeParts.material as MeshStandardMaterial).dispose();
      built.bridgeParts.dispose();
    },
    [built],
  );

  return (
    <>
      {/* Solid: the paving and the bridge decks are walked on. */}
      <mesh
        geometry={built.geometry}
        material={built.paving}
        receiveShadow
        userData={{ solid: true }}
      />
      <primitive object={built.bridgeParts} userData={{ solid: true }} />
    </>
  );
}
