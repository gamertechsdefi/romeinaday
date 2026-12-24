"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  AdditiveBlending,
  Color,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  RingGeometry,
} from "three";
import { WATER_LEVEL } from "../data/layout";
import { LASTS, RINGS } from "./ripples";

const m = new Matrix4();
const c = new Color();

/** The swimmers' wakes: pale rings that widen and fade. */
export default function Wakes() {
  const mesh = useMemo(() => {
    const made = new InstancedMesh(
      new RingGeometry(0.62, 1, 26).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
      RINGS.length,
    );
    made.frustumCulled = false;
    made.setColorAt(0, c.set(0));
    made.name = "ripples";
    return made;
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  useFrame((_, dt) => {
    let n = 0;
    for (const r of RINGS) {
      if (r.t >= LASTS) continue;
      r.t += dt;
      const k = Math.min(1, r.t / LASTS);
      const w = r.size * (0.25 + 0.95 * Math.sqrt(k));
      m.makeScale(w, 1, w).setPosition(r.x, WATER_LEVEL + 0.035, r.z);
      mesh.setMatrixAt(n, m);
      // Added to the water, so fading is only going dark.
      mesh.setColorAt(n, c.setScalar(0.2 * (1 - k) ** 2));
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n === 0) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
