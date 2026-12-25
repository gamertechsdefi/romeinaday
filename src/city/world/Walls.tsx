"use client";

import { useEffect, useMemo } from "react";
import { Color, CylinderGeometry, MeshStandardMaterial } from "three";
import { instanced, standingBox } from "../lib/instancing";
import { surfaced } from "./surface";
import { buildWalls } from "./wallPath";

const BRICK = new Color("#a3654a");

/** Brick tones vary a little from stretch to stretch. */
function tone(color: Color, i: number) {
  const k = 0.92 + ((i * 2654435761) % 1000) / 1000 / 6;
  color.copy(BRICK).multiplyScalar(k);
}

function build() {
  const { curtain, towers, gateTowers } = buildWalls();
  const material = surfaced(
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
    }),
    { pattern: "brick", weather: 0.4 },
  );
  const color = new Color();
  const box = standingBox(0.75);

  const runs = instanced(
    box,
    material,
    [...curtain, ...towers],
    (w, o, c, i) => {
      o.position.set(w.x, w.bottom, w.z);
      o.rotation.y = -w.rot;
      o.scale.set(w.len, w.top - w.bottom, w.thick);
      tone(c, i);
    },
    color,
  );

  const cylinder = new CylinderGeometry(1, 1, 1, 14);
  cylinder.translate(0, 0.5, 0);
  const round = instanced(
    cylinder,
    surfaced(new MeshStandardMaterial({ roughness: 0.92 }), {
      pattern: "brick",
      weather: 0.4,
    }),
    gateTowers,
    (t, o, c, i) => {
      o.position.set(t.x, t.bottom, t.z);
      o.scale.set(t.r, t.top - t.bottom, t.r);
      tone(c, i + 7);
      c.multiplyScalar(1.05);
    },
    color,
  );

  return { runs, round };
}

/** The Aurelian Walls: curtain, square towers and gates. */
export default function Walls() {
  const meshes = useMemo(build, []);

  useEffect(
    () => () => {
      for (const m of [meshes.runs, meshes.round]) {
        m.geometry.dispose();
        (m.material as MeshStandardMaterial).dispose();
        m.dispose();
      }
    },
    [meshes],
  );

  return (
    <>
      <primitive object={meshes.runs} userData={{ solid: true }} />
      <primitive object={meshes.round} userData={{ solid: true }} />
    </>
  );
}
