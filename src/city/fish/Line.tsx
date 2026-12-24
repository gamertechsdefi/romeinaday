"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";
import { LINE, playNow } from "../play/state";
import { ripple } from "../swim/ripples";
import { ROD } from "../walk/poses";

/** Metres out from the angler. */
const OUT = 6.2;

/** The line from the rod's tip, and the cork float at its end. */
export default function FishingLine() {
  const made = useMemo(() => {
    const cork = new Mesh(
      new SphereGeometry(0.09, 10, 8),
      new MeshStandardMaterial({ color: "#b3321f", roughness: 0.6 }),
    );
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(new Array(27), 3));
    const line = new Line(g, new LineBasicMaterial({ color: "#efe9d8" }));
    line.frustumCulled = false;
    const root = new Group();
    root.add(cork, line);
    return { root, cork, line, ring: 0 };
  }, []);
  useFrame(({ clock }, dt) => {
    const { mode, bite } = playNow();
    made.root.visible = mode === "line";
    if (mode !== "line") return;
    const t = clock.elapsedTime;
    const { cork, line } = made;
    // Out through the air, then bobbing; pulled under by a bite.
    const u = Math.min(1, (performance.now() - LINE.since) / 700);
    const x = LINE.x + Math.sin(LINE.yaw) * OUT * u;
    const z = LINE.z + Math.cos(LINE.yaw) * OUT * u;
    const y =
      u < 1
        ? 1.4 + 1.8 * Math.sin(Math.PI * u) - 1.4 * u
        : bite
          ? -0.14 + 0.1 * Math.sin(t * 22)
          : 0.03 + 0.025 * Math.sin(t * 2.1);
    cork.position.set(x, y, z);
    made.ring -= dt;
    if (u === 1 && made.ring <= 0) {
      made.ring = bite ? 0.22 : 2.4;
      ripple(x, z, bite ? 1.1 : 0.4);
    }
    const p = line.geometry.attributes.position;
    for (let i = 0; i < 9; i++) {
      const k = i / 8;
      const sag = bite ? 0 : 0.5 * Math.sin(Math.PI * k);
      p.setXYZ(
        i,
        ROD.tip.x + (x - ROD.tip.x) * k,
        ROD.tip.y + (y - ROD.tip.y) * k - sag,
        ROD.tip.z + (z - ROD.tip.z) * k,
      );
    }
    p.needsUpdate = true;
  });
  return <primitive object={made.root} />;
}
