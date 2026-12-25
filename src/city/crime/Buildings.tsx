"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState } from "react";
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three";
import { lifePlaces } from "../life/places";
import { blockProp, type PropBox } from "../walk/blocks";
import Citizen, { newPose } from "../walk/Citizen";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { weapon } from "../walk/weapons";
import { groundAt } from "../world/heightfield";
import {
  BACK_Z,
  BARS_Z,
  CELL_W,
  CELLS,
  FRONT_Z,
  HALF_W,
  inStation,
  station,
} from "./station";

const SHOW = 170;
/** The men on duty are only drawn from this near. */
const DUTY = 40;
const WALL = "#c9a27c";
const BASE = "#8d3b2c";
const TILE = "#a9583a";
const STONE = "#a89f8d";
const WOOD = "#6f4e31";
const STRAW = "#c9a95c";
const RED = "#8e2f25";
const H = 3.1;
const DEEP = FRONT_Z - BACK_Z;
const MID = (FRONT_Z + BACK_Z) / 2;

type Block = [
  colour: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  solid?: boolean,
];

/** Boxes by their middle and foot, in the station's frame. */
const BLOCKS: Block[] = [
  // The floor it all stands on, reaching down into a slope.
  [STONE, 0, -1.6, MID, HALF_W * 2 + 0.6, 1.6, DEEP + 0.6, true],
  [STONE, 0, -1.6, FRONT_Z + 0.55, 3.4, 1.43, 0.6, true],
  // Back and sides, painted red to the waist.
  [WALL, 0, 0, BACK_Z, HALF_W * 2, H, 0.24, true],
  [WALL, -HALF_W, 0, MID, 0.24, H, DEEP, true],
  [WALL, HALF_W, 0, MID, 0.24, H, DEEP, true],
  [BASE, 0, 0, BACK_Z + 0.13, HALF_W * 2 - 0.3, 1, 0.04],
  // Between the cells.
  ...[-1.475, 1.475].map(
    (x): Block => [
      WALL,
      x,
      0,
      (BARS_Z + BACK_Z) / 2,
      0.16,
      H,
      BARS_Z - BACK_Z,
      true,
    ],
  ),
  // Benches with straw on them.
  ...CELLS.map((x): Block => [WOOD, x, 0, BACK_Z + 0.55, 2.3, 0.42, 0.7, true]),
  ...CELLS.map((x): Block => [STRAW, x, 0.42, BACK_Z + 0.55, 2.1, 0.09, 0.6]),
  // The roof over cells and porch.
  [TILE, 0, H, MID, HALF_W * 2 + 1, 0.22, DEEP + 1],
  [WOOD, 0, H - 0.22, FRONT_Z - 0.1, HALF_W * 2, 0.22, 0.24],
  // Their table, and red hangings either side of the way in.
  [WOOD, 3.1, 0, FRONT_Z - 1.1, 1.7, 0.8, 0.8, true],
  [RED, -3.6, 0.9, FRONT_Z + 0.03, 0.8, 1.9, 0.05],
  [RED, 3.6, 0.9, FRONT_Z + 0.03, 0.8, 1.9, 0.05],
];

function build() {
  const g = new Group();
  g.name = "station";
  const unit = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const m = new Matrix4();
  const none = new Quaternion();
  for (const colour of new Set(BLOCKS.map((b) => b[0]))) {
    const of = BLOCKS.filter((b) => b[0] === colour);
    const mesh = new InstancedMesh(
      unit,
      new MeshStandardMaterial({ color: colour, roughness: 0.95 }),
      of.length,
    );
    of.forEach(([, x, y, z, w, h, d], i) => {
      mesh.setMatrixAt(
        i,
        m.compose(new Vector3(x, y, z), none, new Vector3(w, h, d)),
      );
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  // Columns of the porch.
  const columns = [-4.4, -1.8, 1.8, 4.4];
  const shaft = new InstancedMesh(
    new CylinderGeometry(0.15, 0.19, H - 0.2, 10).translate(
      0,
      (H - 0.2) / 2,
      0,
    ),
    new MeshStandardMaterial({ color: "#d8c7a4", roughness: 0.9 }),
    columns.length,
  );
  columns.forEach((x, i) => {
    shaft.setMatrixAt(i, m.makeTranslation(x, 0, FRONT_Z - 0.1));
  });
  shaft.castShadow = true;
  g.add(shaft);
  // Iron bars across the cells.
  const each = 13;
  const iron = new MeshStandardMaterial({
    color: "#3b3a3a",
    roughness: 0.5,
    metalness: 0.6,
  });
  const bars = new InstancedMesh(
    new CylinderGeometry(0.028, 0.028, H, 6).translate(0, H / 2, 0),
    iron,
    each * CELLS.length,
  );
  CELLS.forEach((x, k) => {
    for (let i = 0; i < each; i++)
      bars.setMatrixAt(
        k * each + i,
        m.makeTranslation(x + ((i + 0.5) / each - 0.5) * CELL_W, 0, BARS_Z),
      );
  });
  g.add(bars);
  const rails = new InstancedMesh(unit, iron, 2);
  [0.95, 2.1].forEach((y, i) => {
    rails.setMatrixAt(
      i,
      m.compose(
        new Vector3(0, y, BARS_Z),
        none,
        new Vector3(HALF_W * 2 - 0.2, 0.06, 0.07),
      ),
    );
  });
  g.add(rails);
  return g;
}

/** An armourer's counter before the door, with what is for sale on it. */
function counter() {
  const g = new Group();
  const unit = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const put = (
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const b = new Mesh(
      unit,
      new MeshStandardMaterial({ color, roughness: 0.9 }),
    );
    b.position.set(x, y, z);
    b.scale.set(w, h, d);
    b.castShadow = true;
    g.add(b);
  };
  put(WOOD, 0, 0, -0.62, 2.4, 0.9, 0.5);
  // Posts for the awning.
  put(WOOD, -1.3, 0, -0.42, 0.07, 2.35, 0.07);
  put(WOOD, 1.3, 0, -0.42, 0.07, 2.35, 0.07);
  put("#3f5a6b", 0, 2.35, -0.72, 2.8, 0.05, 1.0);
  put("#d9c49a", 0, 1.05, -1.1, 2.4, 1.15, 0.06);
  // A jerkin hung up, and blades on the board and the counter.
  put("#5a3d28", 0.8, 1.25, -1.02, 0.5, 0.75, 0.1);
  (["sword", "dagger", "cudgel", "sword"] as const).forEach((id, i) => {
    const w = weapon(id);
    if (i < 3) {
      w.position.set(-0.85 + i * 0.4, 1.3, -1.02);
      w.rotation.x = -Math.PI / 2;
    } else {
      w.position.set(-0.7, 0.93, -0.6);
      w.rotation.y = Math.PI / 2;
    }
    g.add(w);
  });
  return g;
}

/** What of a counter is solid: the board, and the wall of goods behind it. */
const COUNTER: PropBox[] = [
  [0, -0.62, 2.4, 0.5, 0.95],
  [0, -1.1, 2.4, 0.2, 2.2],
];

const DUTY_AT: [x: number, z: number, turn: number][] = [
  [-1.1, FRONT_Z + 0.75, 0],
  [2.9, FRONT_Z - 1.9, 0],
];

function OnDuty() {
  const poses = useRef(DUTY_AT.map(() => newPose()));
  return (
    <>
      {DUTY_AT.map(([x, z, turn], i) => {
        const at = inStation(x, z);
        if (!at) return null;
        return (
          <group
            key={x}
            position={[at.x, i === 0 ? groundAt(at.x, at.z) : at.y, at.z]}
            rotation-y={at.yaw + turn}
          >
            <Citizen
              watch
              pose={poses.current[i]}
              character={{
                name: "The watch",
                sex: "male",
                skin: i * 2 + 1,
                face: i * 3 + 1,
                hair: "Hair_Buzzed",
                hairColor: "#2b1d14",
                origin: "",
              }}
            />
          </group>
        );
      })}
    </>
  );
}

/** The station of the watch with its cells, and the armourers' counters. */
export default function Buildings({ walk }: { walk: Walk }) {
  const [duty, setDuty] = useState(false);
  const made = useMemo(() => {
    const root = new Group();
    root.name = "crime-buildings";
    const st = station();
    const house = st ? build() : null;
    if (st && house) {
      house.position.set(st.x, st.y, st.z);
      house.rotation.y = st.yaw;
      root.add(house);
      const solid = (
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
      ) => {
        const at = inStation(x, z);
        if (at) walk.block({ ...at, y: st.y + y }, { w, h, d });
      };
      for (const [, x, y, z, w, h, d, hard] of BLOCKS)
        if (hard) solid(x, y, z, w, h, d);
      solid(0, 0, BARS_Z, HALF_W * 2, H, 0.12);
    }
    const shops = lifePlaces()
      .filter((p) => p.kind === "shop")
      .map((place) => {
        const obj = counter();
        obj.rotation.y = place.yaw + Math.PI;
        obj.visible = false;
        root.add(obj);
        return { place, obj, placed: false };
      });
    return { root, st, house, shops };
  }, [walk]);

  useFrame(() => {
    const { st, house, shops } = made;
    if (st && house) {
      const d = Math.hypot(st.x - PLAYER.x, st.z - PLAYER.z);
      house.visible = d < SHOW;
      if (d < DUTY !== duty) setDuty(d < DUTY);
    }
    for (const s of shops) {
      const { x, z } = s.place;
      s.obj.visible = Math.hypot(x - PLAYER.x, z - PLAYER.z) < SHOW;
      if (!s.obj.visible || s.placed) continue;
      const y = walk.floor(x, groundAt(x, z) + 2, z, 2, 6);
      if (y === null) s.obj.visible = false;
      else {
        s.obj.position.set(x, y, z);
        s.placed = true;
        blockProp(walk, s.obj, COUNTER);
      }
    }
  });

  return (
    <>
      <primitive object={made.root} />
      <Suspense fallback={null}>{duty && <OnDuty />}</Suspense>
    </>
  );
}
