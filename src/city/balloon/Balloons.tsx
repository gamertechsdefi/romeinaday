"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import type { Walk } from "../walk/physics";
import { BAG, BASKET, DECK, type Flying, SKY } from "./flight";
import { PAD, padHeight } from "./place";

/** The bag's outline, from its mouth up: radius, and height over the basket. */
const OUTLINE: [number, number][] = [
  [1.1, 5.3],
  [2.2, 6.7],
  [3.9, 8.7],
  [5.4, 10.8],
  [6.2, 12.6],
  [BAG.r, 14.2],
  [6, 16.1],
  [5, 17.8],
  [3.4, 19.1],
  [1.7, 19.8],
  [0, 20],
];
const GORES = 16;
const CRIMSON = new Color("#96302a");
const CREAM = new Color("#ecdcb8");
const GOLD = new Color("#cfa04a");

/** Sewn of crimson and cream gores, with a gold band round the middle. */
function bag() {
  const g = new LatheGeometry(
    OUTLINE.map(([r, y]) => new Vector2(r, y)),
    GORES * 3,
  ).toNonIndexed();
  const p = g.attributes.position;
  const colours = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const gore = Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * GORES);
    const c =
      y > 12.6 && y < 14.2 ? GOLD : gore % 2 ? CRIMSON : y < 6.7 ? GOLD : CREAM;
    for (let k = 0; k < 3; k++) c.toArray(colours, (i + k) * 3);
  }
  g.setAttribute("color", new BufferAttribute(colours, 3));
  g.computeVertexNormals();
  return g;
}

let parts: ReturnType<typeof make> | null = null;
function make() {
  return {
    bag: bag(),
    box: new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    rope: new CylinderGeometry(0.018, 0.018, 1, 5).translate(0, 0.5, 0),
    ring: new CylinderGeometry(0.42, 0.5, 0.35, 14, 1, true),
    flame: new SphereGeometry(0.3, 10, 8).translate(0, 0.3, 0),
    cloth: new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      side: 2,
      // Lit through, a little, as cloth is.
      emissive: "#5a2a18",
      emissiveIntensity: 0.18,
    }),
    wicker: new MeshStandardMaterial({ color: "#a37a45", roughness: 1 }),
    rim: new MeshStandardMaterial({ color: "#6e2d22", roughness: 0.8 }),
    cord: new MeshStandardMaterial({ color: "#c9b48a", roughness: 1 }),
    bronze: new MeshStandardMaterial({
      color: "#8a6a34",
      metalness: 0.6,
      roughness: 0.4,
    }),
    fire: new MeshBasicMaterial({
      color: "#ffb04a",
      transparent: true,
      opacity: 0.85,
    }),
  };
}

const UP = new Vector3(0, 1, 0);
const along = new Vector3();
const turn = new Quaternion();

/** One balloon, its basket standing on its origin. */
function balloon() {
  parts ??= make();
  const p = parts;
  const g = new Group();
  const box = (
    m: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const o = new Mesh(p.box, m);
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.castShadow = true;
    o.receiveShadow = true;
    g.add(o);
  };
  const rope = (a: number[], b: number[]) => {
    const o = new Mesh(p.rope, p.cord);
    along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    o.position.set(a[0], a[1], a[2]);
    o.scale.y = along.length();
    o.quaternion.copy(turn.setFromUnitVectors(UP, along.normalize()));
    g.add(o);
    return o;
  };
  const h = BASKET / 2;
  const wall = 0.96;
  box(p.wicker, 0, 0, 0, BASKET, DECK, BASKET);
  for (const s of [-1, 1]) {
    box(p.wicker, s * h, 0.04, 0, 0.07, wall, BASKET);
    box(p.wicker, 0, 0.04, s * h, BASKET, wall, 0.07);
    box(p.rim, s * h, wall, 0, 0.13, 0.1, BASKET + 0.13);
    box(p.rim, 0, wall, s * h, BASKET + 0.13, 0.1, 0.13);
    // Sandbags over the side.
    box(p.cord, s * (h + 0.12), 0.35, 0.45, 0.2, 0.34, 0.24);
    box(p.cord, s * (h + 0.12), 0.35, -0.45, 0.2, 0.34, 0.24);
  }
  // From the corners to the burner's ring, and on up to the bag.
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      rope([x * h, wall, z * h], [x * 0.34, 3, z * 0.34]);
      rope([x * h, wall, z * h], [x * 1.55, 6.7, z * 1.55]);
      rope([x * 0.34, 3, z * 0.34], [x * 0.78, 5.3, z * 0.78]);
    }
  const ring = new Mesh(p.ring, p.bronze);
  ring.position.y = 3.05;
  const flame = new Mesh(p.flame, p.fire);
  flame.position.y = 3.15;
  const envelope = new Mesh(p.bag, p.cloth);
  envelope.castShadow = true;
  g.add(ring, flame, envelope);
  return { g, flame };
}
type Made = ReturnType<typeof balloon>;

function place(b: Made, at: Flying, t: number) {
  b.g.position.set(at.x, at.y, at.z);
  b.g.rotation.y = at.yaw;
  const flicker = 0.85 + 0.15 * Math.sin(t * 31) * Math.sin(t * 17);
  b.flame.visible = at.burn > 0.05;
  b.flame.scale.set(0.8, (0.5 + 3.4 * at.burn) * flicker, 0.8);
}

/** The one tied down beside the museum, and every one that is up. */
export default function Balloons({ walk }: { walk: Walk }) {
  const made = useMemo(() => {
    const root = new Group();
    root.name = "balloons";
    const tied = balloon();
    root.add(tied.g);
    return { root, tied, up: new Map<string, Made>() };
  }, []);

  // The basket can be bumped into, while it is there.
  const solid = useMemo(() => ({ off: null as (() => void) | null }), []);
  useEffect(
    () => () => {
      solid.off?.();
      solid.off = null;
    },
    [solid],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    let taken = false;
    for (const [id, at] of SKY) {
      let b = made.up.get(id);
      if (!b) {
        b = balloon();
        made.up.set(id, b);
        made.root.add(b.g);
      }
      place(b, at, t);
      if (Math.hypot(at.x - PAD.x, at.y - padHeight(), at.z - PAD.z) < 22)
        taken = true;
    }
    for (const [id, b] of made.up)
      if (!SKY.has(id)) {
        made.root.remove(b.g);
        made.up.delete(id);
      }
    made.tied.g.visible = !taken;
    if (!taken) {
      const y = padHeight();
      place(made.tied, { x: PAD.x, y, z: PAD.z, yaw: -PAD.rot, burn: 0.12 }, t);
      // Swaying on its ropes.
      made.tied.g.rotation.z = 0.008 * Math.sin(t * 0.7);
      made.tied.g.rotation.x = 0.006 * Math.sin(t * 0.53);
      solid.off ??= walk.block(
        { x: PAD.x, y, z: PAD.z, yaw: -PAD.rot },
        { w: BASKET, h: 1.05, d: BASKET },
      );
    } else if (solid.off) {
      solid.off();
      solid.off = null;
    }
  });
  return <primitive object={made.root} />;
}
