"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import type { Place } from "../life/places";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";
import { dropHorse, herd } from "./herd";
import { rails, tiedAt } from "./tied";

/** The horses at a rail are shown from this near. */
const NEAR = 85;
/** In the rail's own frame: the bar and its two posts. */
const PARTS = [
  [0, 1, -0.95, 2.7, 0.09, 0.09],
  [-1.25, 0.5, -0.95, 0.11, 1.05, 0.11],
  [1.25, 0.5, -0.95, 0.11, 1.05, 0.11],
] as const;
const UP = new Vector3(0, 1, 0);

/** Horses left tied up about the city, while their owners are indoors. */
export default function Rails({ walk }: { walk: Walk }) {
  const made = useMemo(() => {
    const at = rails().map((place) => ({
      place,
      y: groundAt(place.x, place.z),
      placed: false,
      out: 0,
    }));
    // The whole city's in one draw.
    const wood = new InstancedMesh(
      new BoxGeometry(1, 1, 1),
      new MeshStandardMaterial({ color: "#6f4e31", roughness: 0.95 }),
      at.length * PARTS.length,
    );
    wood.castShadow = true;
    wood.frustumCulled = false;
    const m = new Matrix4();
    const part = new Matrix4();
    const q = new Quaternion();
    const none = new Quaternion();
    const one = new Vector3(1, 1, 1);
    const set = (i: number, p: Place, y: number) => {
      m.compose(
        new Vector3(p.x, y, p.z),
        q.setFromAxisAngle(UP, p.yaw + Math.PI),
        one,
      );
      PARTS.forEach(([x, py, z, w, h, d], k) => {
        part.compose(new Vector3(x, py, z), none, new Vector3(w, h, d));
        wood.setMatrixAt(i * PARTS.length + k, part.premultiply(m));
      });
      wood.instanceMatrix.needsUpdate = true;
    };
    at.forEach((r, i) => {
      set(i, r.place, r.y);
    });
    return { at, wood, set };
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new walk has none of the old one's blocks
  useEffect(() => {
    for (const r of made.at) r.placed = false;
    return () => {
      for (const r of made.at) {
        for (let i = 0; i < 2; i++) dropHorse(r.place.id + i);
        r.out = 0;
      }
    };
  }, [made, walk]);

  useFrame((_, dt) => {
    made.at.forEach((r, i) => {
      const { place } = r;
      const near = Math.hypot(place.x - PLAYER.x, place.z - PLAYER.z) < NEAR;
      if (!near && r.out === 0) return;
      const yaw = place.yaw + Math.PI;
      const s = Math.sin(yaw);
      const c = Math.cos(yaw);
      if (near && !r.placed) {
        const g = groundAt(place.x, place.z);
        const floor = walk.floor(place.x, g + 1, place.z, 1, 4);
        if (floor !== null) {
          r.y = floor;
          r.placed = true;
          made.set(i, place, floor);
          walk.block(
            { x: place.x - s * 0.95, y: floor, z: place.z - c * 0.95, yaw },
            { w: 2.7, h: 1.1, d: 0.15 },
          );
        }
      }
      const tied = near ? tiedAt(place.id) : 0;
      for (let k = tied; k < r.out; k++) dropHorse(place.id + k);
      r.out = tied;
      const lift = r.y - groundAt(place.x, place.z);
      for (let k = 0; k < tied; k++) {
        const x = k === 0 ? -0.65 : 0.65;
        const z = -2.75;
        const hx = place.x + x * c + z * s;
        const hz = place.z - x * s + z * c;
        herd().put(
          place.id + k,
          {
            x: hx,
            y: groundAt(hx, hz) + lift,
            z: hz,
            yaw: yaw + (k === 0 ? 0.08 : -0.06),
            speed: 0,
          },
          i * 3 + k * 2,
          dt,
        );
      }
    });
  });

  return <primitive object={made.wood} />;
}
