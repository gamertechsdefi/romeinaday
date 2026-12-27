"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Group, Mesh, MeshStandardMaterial } from "three";
import { stallPlaces } from "../life/places";
import { blockProp } from "../walk/blocks";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";
import { stallShape, stallSolid } from "./build";
import type { Stall } from "./wares";

/** Stalls are shown from this near, and throw shadows from nearer. */
const SHOW = 170;
const SHADES = 55;

/** The markets' stalls, and the shops in the houses round them. Who stands
 * at them is of the city's own crowd (people/generatePeople.ts). */
export default function Markets({ walk }: { walk: Walk }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new walk has none of the old one's blocks
  const made = useMemo(() => {
    const root = new Group();
    root.name = "markets";
    const material = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
    });
    const all = stallPlaces().map((place) => ({
      place,
      stall: place.stall as Stall,
      mesh: null as Mesh | null,
      placed: false,
    }));
    return { root, material, all };
  }, [walk]);
  useEffect(() => () => made.material.dispose(), [made]);

  useFrame(() => {
    // One made in a frame, at most: a market is walked up to, not met.
    let fresh = 1;
    for (const s of made.all) {
      const { x, z, yaw } = s.place;
      const d = Math.hypot(x - PLAYER.x, z - PLAYER.z);
      if (d < SHOW && !s.placed && fresh > 0) {
        const y = walk.floor(x, groundAt(x, z) + 2, z, 2, 6);
        if (y !== null) {
          fresh--;
          const { trade, open } = s.stall;
          s.mesh = new Mesh(stallShape(trade, open), made.material);
          s.mesh.receiveShadow = true;
          s.mesh.position.set(x, y, z);
          s.mesh.rotation.y = yaw + Math.PI;
          made.root.add(s.mesh);
          blockProp(walk, s.mesh, stallSolid(open));
          s.placed = true;
        }
      }
      if (!s.mesh) continue;
      s.mesh.visible = d < SHOW;
      s.mesh.castShadow = d < SHADES;
    }
  });
  return <primitive object={made.root} />;
}
