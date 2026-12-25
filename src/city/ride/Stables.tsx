"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  ConeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { lifePlaces } from "../life/places";
import { blockProp, type PropBox } from "../walk/blocks";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";
import { dropHorse, herd } from "./herd";

/** Stables are shown from this near, and their horses. */
const SHOW = 170;
const HORSES = 85;
/** Where each horse stands under the roof, and its coat. */
const STALLS = [-1.75, 0, 1.75];

const WOOD = "#6f4e31";
const TILE = "#a9583a";
const STRAW = "#c9a95c";
const STONE = "#a89f8d";

type Block = [
  colour: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tilt?: number,
];

/** In the place's own frame: +z is towards whoever comes to it. */
const BLOCKS: Block[] = [
  // Posts, higher at the front, and a tiled roof leaning back on them.
  ...[-2.8, 2.8].flatMap((x): Block[] => [
    [WOOD, x, 1.45, -2.5, 0.16, 2.9, 0.16],
    [WOOD, x, 1.25, -5.7, 0.16, 2.5, 0.16],
  ]),
  [WOOD, 0, 2.86, -2.5, 5.9, 0.16, 0.16],
  [TILE, 0, 2.82, -4.05, 6.5, 0.12, 4.1, -0.12],
  // Boards at the back, and between the stalls.
  [WOOD, 0, 1, -5.75, 5.7, 1.7, 0.08],
  [WOOD, -0.88, 0.75, -4.4, 0.07, 0.9, 2.5],
  [WOOD, 0.88, 0.75, -4.4, 0.07, 0.9, 2.5],
  // The rail they are tied to, a water trough, and hay.
  [WOOD, 0, 1.02, -2.2, 5.6, 0.1, 0.1],
  [WOOD, -2.75, 0.5, -2.2, 0.12, 1, 0.12],
  [WOOD, 2.75, 0.5, -2.2, 0.12, 1, 0.12],
  [STONE, -3.7, 0.28, -2.7, 0.8, 0.56, 1.9],
  ["#5f8c96", -3.7, 0.53, -2.7, 0.6, 0.08, 1.7],
  [STRAW, 3.65, 0.3, -3.1, 0.95, 0.6, 1.2],
  [STRAW, 3.6, 0.82, -3.2, 0.75, 0.45, 0.95],
];

/** The trough and the hay beside it. */
const YARD: PropBox[] = [
  [-3.7, -2.7, 0.8, 1.9, 0.56],
  [3.65, -3.1, 0.95, 1.2, 0.9],
  [3.7, -4.7, 1.2, 1.2, 0.6],
];

function stall() {
  const g = new Group();
  const box = new BoxGeometry(1, 1, 1);
  const m = new Matrix4();
  const q = new Quaternion();
  const x = new Vector3(1, 0, 0);
  for (const colour of [WOOD, TILE, STRAW, STONE, "#5f8c96"]) {
    const of = BLOCKS.filter((b) => b[0] === colour);
    const mesh = new InstancedMesh(
      box,
      new MeshStandardMaterial({ color: colour, roughness: 0.95 }),
      of.length,
    );
    of.forEach(([, px, py, pz, w, h, d, tilt = 0], i) => {
      mesh.setMatrixAt(
        i,
        m.compose(
          new Vector3(px, py, pz),
          q.setFromAxisAngle(x, tilt),
          new Vector3(w, h, d),
        ),
      );
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  const heap = new InstancedMesh(
    new ConeGeometry(0.9, 0.7, 9),
    new MeshStandardMaterial({ color: STRAW, roughness: 1 }),
    1,
  );
  heap.setMatrixAt(0, m.makeTranslation(3.7, 0.33, -4.7));
  g.add(heap);
  return g;
}

/** The stables that let horses, and all the saddle horses there are to see. */
export default function Stables({ walk }: { walk: Walk }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new walk has none of the old one's blocks
  const made = useMemo(() => {
    const root = new Group();
    root.name = "stables";
    const yards = lifePlaces()
      .filter((p) => p.kind === "stable")
      .map((place) => {
        const obj = stall();
        obj.rotation.y = place.yaw + Math.PI;
        obj.position.set(place.x, groundAt(place.x, place.z), place.z);
        obj.visible = false;
        root.add(obj);
        return { place, obj, placed: false, out: false };
      });
    root.add(herd().root);
    return { root, yards };
  }, [walk]);
  useEffect(
    () => () => {
      for (const y of made.yards)
        for (let i = 0; i < STALLS.length; i++) dropHorse(`${y.place.id}${i}`);
    },
    [made],
  );

  useFrame((_, dt) => {
    made.yards.forEach((y, k) => {
      const { place, obj } = y;
      const d = Math.hypot(place.x - PLAYER.x, place.z - PLAYER.z);
      obj.visible = d < SHOW;
      if (d < SHOW && !y.placed) {
        const g = groundAt(place.x, place.z);
        const floor = walk.floor(place.x, g + 1, place.z, 1, 4);
        if (floor !== null) {
          obj.position.y = floor;
          y.placed = true;
          // The stalls, from the rail to the boards at the back.
          const yaw = obj.rotation.y;
          walk.block(
            {
              x: place.x - Math.sin(yaw) * 4,
              y: floor,
              z: place.z - Math.cos(yaw) * 4,
              yaw,
            },
            { w: 5.8, h: 2.7, d: 3.6 },
          );
          blockProp(walk, obj, YARD);
        }
      }
      const out = d < HORSES;
      if (!out && !y.out) return;
      y.out = out;
      const c = Math.cos(obj.rotation.y);
      const s = Math.sin(obj.rotation.y);
      STALLS.forEach((x, i) => {
        const key = `${place.id}${i}`;
        if (!out) {
          dropHorse(key);
          return;
        }
        const z = -3.95;
        const hx = place.x + x * c + z * s;
        const hz = place.z - x * s + z * c;
        herd().put(
          key,
          {
            x: hx,
            y: groundAt(hx, hz) + (obj.position.y - groundAt(place.x, place.z)),
            z: hz,
            yaw: obj.rotation.y,
            speed: 0,
          },
          k + i * 2 + 1,
          dt,
        );
      });
    });
  });

  return <primitive object={made.root} />;
}
