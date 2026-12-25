"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
} from "three";
import { lifePlaces } from "../life/places";
import { blockProp, type PropBox } from "../walk/blocks";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";

const SHOW = 170;
const looks = new Map<string, MeshStandardMaterial>();
const look = (color: string, roughness = 0.9) => {
  let m = looks.get(color);
  if (!m) {
    m = new MeshStandardMaterial({ color, roughness });
    looks.set(color, m);
  }
  return m;
};
const unit = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const jar = new LatheGeometry(
  [
    [0, 0],
    [0.05, 0.02],
    [0.17, 0.32],
    [0.18, 0.5],
    [0.07, 0.66],
    [0.055, 0.82],
    [0.085, 0.86],
  ].map(([x, y]) => new Vector2(x, y)),
  14,
);

function box(
  g: Group,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const b = new Mesh(unit, look(color));
  b.position.set(x, y, z);
  b.scale.set(w, h, d);
  b.castShadow = true;
  b.receiveShadow = true;
  g.add(b);
  return b;
}

/** A tavern's front: the counter with its sunk jars, an awning, and before it
 * a round table with a dice cup. In the place's frame, +z is the street. */
function tavern() {
  const g = new Group();
  box(g, "#a8452f", 0.75, 0, -0.75, 2, 0.95, 0.55);
  box(g, "#e2d5bb", 0.75, 0.95, -0.75, 2.1, 0.06, 0.65);
  for (const x of [0.1, 0.75, 1.4]) {
    const mouth = new Mesh(
      new CylinderGeometry(0.17, 0.17, 0.05, 18),
      look("#5b3a22"),
    );
    mouth.position.set(x, 1.02, -0.75);
    g.add(mouth);
  }
  for (const [x, z] of [
    [-1.35, -1],
    [-1, -1.05],
    [-0.68, -0.98],
  ]) {
    const j = new Mesh(jar, look("#b5764a"));
    j.position.set(x, 0, z);
    j.castShadow = true;
    g.add(j);
  }
  for (const x of [-1.6, 1.95]) box(g, "#6f4e31", x, 0, -0.35, 0.08, 2.4, 0.08);
  const awning = box(g, "#7d2f3f", 0.18, 2.4, -0.68, 3.9, 0.05, 1.15);
  awning.rotation.x = 0.12;
  box(g, "#e2c06a", 0.18, 2.3, -0.12, 3.9, 0.12, 0.04);
  // The table.
  const top = new Mesh(
    new CylinderGeometry(0.48, 0.48, 0.05, 24),
    look("#8a6238"),
  );
  top.position.set(-0.95, 0.74, 0.35);
  const leg = new Mesh(
    new CylinderGeometry(0.06, 0.2, 0.74, 8),
    look("#6f4e31"),
  );
  leg.position.set(-0.95, 0.37, 0.35);
  const cup = new Mesh(
    new CylinderGeometry(0.06, 0.045, 0.13, 12),
    look("#4a3323"),
  );
  cup.position.set(-1.12, 0.83, 0.25);
  g.add(top, leg, cup);
  for (const o of [top, leg, cup]) o.castShadow = true;
  for (const [x, z, r] of [
    [-0.85, 0.42, 0.4],
    [-0.76, 0.3, 1.1],
    [-0.95, 0.24, 0.1],
  ])
    box(g, "#f2ead8", x, 0.765, z, 0.05, 0.05, 0.05).rotation.y = r;
  for (const [x, z] of [
    [-1.65, 0.45],
    [-0.75, 1.05],
  ]) {
    const stool = new Mesh(
      new CylinderGeometry(0.19, 0.16, 0.45, 12),
      look("#7b5a3a"),
    );
    stool.position.set(x, 0.225, z);
    stool.castShadow = true;
    g.add(stool);
  }
  return g;
}

/** The fishmonger's: a sloping slab with the morning's catch. */
function fishStall() {
  const g = new Group();
  box(g, "#6f4e31", 0, 0, -1.15, 2.3, 0.78, 0.8);
  const slab = box(g, "#d8d3c4", 0, 0.8, -1.12, 2.5, 0.06, 0.95);
  slab.rotation.x = 0.2;
  const body = new SphereGeometry(1, 12, 8);
  const kinds = ["#9aa9ae", "#b9886a", "#7c8f94", "#c7ccc8"];
  for (let i = 0; i < 14; i++) {
    const f = new Group();
    const long = 0.13 + (i % 4) * 0.025;
    const b = new Mesh(body, look(kinds[i % 4], 0.35));
    b.scale.set(0.045, 0.028, long);
    const tail = new Mesh(unit, look(kinds[i % 4], 0.35));
    tail.scale.set(0.075, 0.012, 0.06);
    tail.position.z = -long - 0.02;
    f.add(b, tail);
    const z = i % 2 ? 0.17 : -0.16;
    f.position.set(-1.05 + i * 0.16, 0.91 - z * 0.2, -1.12 + z);
    f.rotation.set(0.2, 0.25 * Math.sin(i * 3), 0);
    b.castShadow = true;
    g.add(f);
  }
  for (const x of [-1.25, 1.25]) box(g, "#6f4e31", x, 0, -0.7, 0.07, 2.3, 0.07);
  box(g, "#2f6470", 0, 2.3, -1.05, 2.8, 0.05, 1.3).rotation.x = 0.1;
  const pan = new Mesh(
    new CylinderGeometry(0.26, 0.2, 0.07, 18),
    look("#3b3a3a"),
  );
  pan.position.set(1.65, 0.62, -1);
  const stove = new Mesh(
    new CylinderGeometry(0.24, 0.3, 0.58, 12),
    look("#a9583a"),
  );
  stove.position.set(1.65, 0.29, -1);
  g.add(pan, stove);
  return g;
}

/** What of them is solid. */
const SOLID: Record<"tavern" | "fishmonger", PropBox[]> = {
  tavern: [
    [0.75, -0.75, 2.1, 0.62, 1],
    [-1, -1, 0.95, 0.4, 0.85],
    [-0.95, 0.35, 0.72, 0.72, 0.77],
    [-1.65, 0.45, 0.32, 0.32, 0.5],
    [-0.75, 1.05, 0.32, 0.32, 0.5],
    [-1.6, -0.35, 0.1, 0.1, 2.4],
    [1.95, -0.35, 0.1, 0.1, 2.4],
  ],
  fishmonger: [
    [0, -1.13, 2.5, 0.92, 0.95],
    [1.65, -1, 0.5, 0.5, 0.65],
  ],
};

/** Taverns, and the fishmonger on the quay. */
export default function Stalls({ walk }: { walk: Walk }) {
  const made = useMemo(() => {
    const root = new Group();
    root.name = "stalls";
    const all = lifePlaces().flatMap((place) => {
      if (place.kind !== "tavern" && place.kind !== "fishmonger") return [];
      const obj = place.kind === "tavern" ? tavern() : fishStall();
      obj.rotation.y = place.yaw + Math.PI;
      obj.visible = false;
      root.add(obj);
      return [{ place, obj, solid: SOLID[place.kind], placed: false }];
    });
    return { root, all };
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new walk has none of the old one's blocks
  useEffect(() => {
    for (const s of made.all) s.placed = false;
  }, [made, walk]);
  useFrame(() => {
    for (const s of made.all) {
      const { x, z } = s.place;
      const near = Math.hypot(x - PLAYER.x, z - PLAYER.z) < SHOW;
      if (near && !s.placed) {
        const y = walk.floor(x, groundAt(x, z) + 2, z, 2, 6);
        if (y !== null) {
          s.obj.position.set(x, y, z);
          s.placed = true;
          blockProp(walk, s.obj, s.solid);
        }
      }
      s.obj.visible = near && s.placed;
    }
  });
  return <primitive object={made.root} />;
}
