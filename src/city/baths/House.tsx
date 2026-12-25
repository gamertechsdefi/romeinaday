"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from "three";
import type { Character } from "../life/model";
import { HALLS } from "../play/state";
import Citizen, { newPose, type Pose } from "../walk/Citizen";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import {
  type Baths,
  BED,
  bathsToWorld,
  DOOR_W,
  FLOOR,
  HALF_X,
  HALF_Z,
  HIGH,
  inBaths,
  POOL,
  ROOM,
  ROOMS,
  type RoomId,
  TREAD,
  TREADS,
  WATER,
} from "./plan";

const WALL = 0.5;
/** The way between two rooms: how wide, how high, and where. */
const WAY = { w: 4, h: 4.6, z: 5.4 };

/* ------------------------------------------------------------ surfaces */

/** Black and white mosaic: a key pattern round the edge of each square. */
function mosaic(tint: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = "#efe6d2";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = "#3a332c";
    g.lineWidth = 9;
    g.strokeRect(14, 14, 228, 228);
    g.lineWidth = 6;
    for (let i = 0; i < 8; i++) {
      const p = 34 + i * 24;
      for (const [x, y] of [
        [p, 34],
        [p, 204],
        [34, p],
        [204, p],
      ])
        g.strokeRect(x, y, 14, 14);
    }
    g.fillStyle = tint;
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? 26 : 52;
      g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    }
    g.fill();
    // The joints between the little stones.
    g.strokeStyle = "rgba(90,78,62,0.16)";
    g.lineWidth = 1;
    for (let i = 0; i <= 256; i += 8) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, 256);
      g.moveTo(0, i);
      g.lineTo(256, i);
      g.stroke();
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** The colours of each room: walls below and above, and its water. */
const LOOKS: Record<
  RoomId,
  { dado: string; wall: string; star: string; water: string }
> = {
  cold: { dado: "#4f7280", wall: "#dfe3dc", star: "#3f6b7d", water: "#3f8fa6" },
  warm: { dado: "#8d3b2c", wall: "#ecd9b4", star: "#a5532f", water: "#58a39a" },
  hot: { dado: "#7a2a1f", wall: "#e6c48f", star: "#8e2f25", water: "#6fb0a0" },
};
const MARBLE = "#e9e1d0";
const PORPHYRY = "#7b3f3a";

type Block = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  solid: boolean;
  /** Stops the camera too. */
  wall: boolean;
};

function blocks(): Block[] {
  const all: Block[] = [];
  const add = (
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    solid = true,
    wall = false,
  ) => all.push({ color, x, y, z, w, h, d, solid, wall });
  const top = FLOOR + HIGH;
  const W = HALF_X * 2;
  // The floor round the pools: before them, behind, and between.
  const front = HALF_Z - POOL.z1;
  add(MARBLE, 0, 0, POOL.z1 + front / 2, W, FLOOR, front);
  const back = POOL.z0 + HALF_Z;
  add(MARBLE, 0, 0, -HALF_Z + back / 2, W, FLOOR, back);
  const deep = POOL.z1 - POOL.z0;
  const midZ = (POOL.z0 + POOL.z1) / 2;
  const edge = ROOM / 2 - POOL.x;
  for (const r of ROOMS)
    for (const s of [-1, 1])
      add(MARBLE, r.x + s * (POOL.x + edge / 2), 0, midZ, edge, FLOOR, deep);
  for (const r of ROOMS) {
    const look = LOOKS[r.id];
    // The bed of the pool, its steps, and a bench to sit on under water.
    add("#9fc0bd", r.x, -0.5, midZ, POOL.x * 2, 0.5 + BED, deep);
    TREADS.forEach((y, i) => {
      const z = POOL.z1 - TREAD * (TREADS.length - 1 - i + 0.5);
      add(MARBLE, r.x, 0, z, POOL.x * 2, y, TREAD);
    });
    add(MARBLE, r.x, 0, POOL.z0 + 0.35, POOL.x * 2, FLOOR - 0.62, 0.7);
    // The walls, in two colours, with a red line between.
    const wall = (
      x: number,
      z: number,
      w: number,
      d: number,
      y0 = FLOOR,
      y1 = top,
    ) => {
      const cut = Math.min(y1, Math.max(y0, FLOOR + 1.6));
      if (cut > y0) add(look.dado, x, y0, z, w, cut - y0, d, true, true);
      if (y1 > cut) add(look.wall, x, cut, z, w, y1 - cut, d, true, true);
      if (y0 < cut && y1 > cut)
        add(PORPHYRY, x, cut - 0.05, z, w + 0.03, 0.1, d + 0.03, false);
    };
    // Behind, with a wide window high up.
    wall(r.x, -HALF_Z - WALL / 2, ROOM, WALL, FLOOR, FLOOR + 4.6);
    wall(r.x, -HALF_Z - WALL / 2, ROOM, WALL, top - 0.7, top);
    for (const x of [-ROOM / 2 + 0.8, -ROOM / 6, ROOM / 6, ROOM / 2 - 0.8])
      add(MARBLE, r.x + x, FLOOR + 4.6, -HALF_Z - WALL / 2, 0.4, 2.7, WALL);
    // In front: the door in the middle room.
    if (r.id === "warm") {
      const side = (ROOM - DOOR_W) / 2;
      for (const s of [-1, 1])
        wall(s * (DOOR_W / 2 + side / 2), HALF_Z + WALL / 2, side, WALL);
      wall(0, HALF_Z + WALL / 2, DOOR_W, WALL, FLOOR + 3.8, top);
      // The doors, shut on the garden.
      add(
        "#5b3a22",
        0,
        FLOOR,
        HALF_Z + WALL / 2 + 0.1,
        DOOR_W,
        3.8,
        0.2,
        true,
        true,
      );
      for (const x of [-0.85, 0.85])
        for (const y of [0.4, 1.6, 2.8])
          add(
            "#8a5a34",
            x,
            FLOOR + y,
            HALF_Z + WALL / 2 - 0.02,
            1.3,
            0.85,
            0.1,
            false,
          );
    } else wall(r.x, HALF_Z + WALL / 2, ROOM, WALL);
    // Benches along the front wall.
    if (r.id !== "warm")
      add(MARBLE, r.x, FLOOR, HALF_Z - 0.35, ROOM - 3, 0.45, 0.6);
  }
  // Between the rooms, with an arch before the pools; and the two ends.
  for (const s of [-1, 1]) {
    const x = (s * ROOM) / 2;
    const look = s < 0 ? LOOKS.cold : LOOKS.hot;
    const z0 = WAY.z - WAY.w / 2;
    const z1 = WAY.z + WAY.w / 2;
    const part = (a: number, b: number, y0 = FLOOR) =>
      add(look.wall, x, y0, (a + b) / 2, WALL, top - y0, b - a, true, true);
    part(-HALF_Z, z0);
    part(z1, HALF_Z);
    part(z0, z1, FLOOR + WAY.h);
    add(
      s < 0 ? LOOKS.cold.dado : LOOKS.hot.dado,
      s * (HALF_X + WALL / 2),
      FLOOR,
      0,
      WALL,
      HIGH,
      HALF_Z * 2 + WALL * 2,
      true,
      true,
    );
  }
  // Outside, down to the garden; and the roof.
  add("#a9583a", 0, top, 0, W + 2.4, 0.4, HALF_Z * 2 + 2.4, true, true);
  add(MARBLE, 0, top - 0.25, 0, W + 1.6, 0.25, HALF_Z * 2 + 1.6, false);
  return all;
}

const unit = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const m = new Matrix4();
const none = new Quaternion();
const at = new Vector3();
const size = new Vector3();

function build(b: Baths, walk: Walk) {
  const root = new Group();
  root.name = `baths-${b.id}`;
  root.position.set(b.x, b.y, b.z);
  root.rotation.y = b.yaw;
  const all = blocks();
  for (const color of new Set(all.map((k) => k.color))) {
    const of = all.filter((k) => k.color === color);
    const mesh = new InstancedMesh(
      unit,
      new MeshStandardMaterial({ color, roughness: 0.7 }),
      of.length,
    );
    of.forEach((k, i) => {
      mesh.setMatrixAt(
        i,
        m.compose(at.set(k.x, k.y, k.z), none, size.set(k.w, k.h, k.d)),
      );
    });
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  for (const k of all)
    if (k.solid)
      walk.block(
        { ...bathsToWorld(b, k.x, k.z), y: b.y + k.y, yaw: b.yaw },
        { w: k.w, h: k.h, d: k.d },
        k.wall,
      );

  const waters: { mesh: Mesh; id: RoomId }[] = [];
  for (const r of ROOMS) {
    const look = LOOKS[r.id];
    // Mosaic before the pool.
    const tiles = mosaic(look.star);
    const deep = HALF_Z - POOL.z1;
    tiles.repeat.set(5, deep / (ROOM / 5));
    const floor = new Mesh(
      new PlaneGeometry(ROOM - WALL, deep - 0.3).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ map: tiles, roughness: 0.45 }),
    );
    floor.position.set(r.x, FLOOR + 0.012, POOL.z1 + deep / 2 + 0.12);
    floor.receiveShadow = true;
    root.add(floor);
    const water = new Mesh(
      new PlaneGeometry(POOL.x * 2, POOL.z1 - POOL.z0, 20, 20).rotateX(
        -Math.PI / 2,
      ),
      new MeshStandardMaterial({
        color: look.water,
        transparent: true,
        opacity: 0.72,
        roughness: 0.12,
        metalness: 0.05,
        side: DoubleSide,
        flatShading: true,
      }),
    );
    water.position.set(r.x, WATER, (POOL.z0 + POOL.z1) / 2);
    root.add(water);
    waters.push({ mesh: water, id: r.id });
    // Columns at the pool's corners.
    const marble = new MeshStandardMaterial({
      color: r.id === "hot" ? PORPHYRY : MARBLE,
      roughness: 0.4,
    });
    const cap = new MeshStandardMaterial({ color: MARBLE, roughness: 0.6 });
    for (const x of [-1, 1])
      for (const z of [POOL.z0 - 0.7, POOL.z1 + 0.75]) {
        const px = r.x + x * (POOL.x + 0.75);
        const shaft = new Mesh(
          new CylinderGeometry(0.3, 0.36, HIGH - 0.9, 18),
          marble,
        );
        shaft.position.set(px, FLOOR + 0.3 + (HIGH - 0.9) / 2, z);
        const foot = new Mesh(unit, cap);
        foot.position.set(px, FLOOR, z);
        foot.scale.set(0.95, 0.3, 0.95);
        const head = new Mesh(unit, cap);
        head.position.set(px, FLOOR + HIGH - 0.6, z);
        head.scale.set(1, 0.35, 1);
        root.add(shaft, foot, head);
        walk.block(
          { ...bathsToWorld(b, px, z), y: b.y + FLOOR, yaw: b.yaw },
          { w: 0.72, h: HIGH, d: 0.72 },
        );
      }
  }
  // The braziers that light the warm room, and a lion's mouth for each pool.
  const bronze = new MeshStandardMaterial({
    color: "#8a6a34",
    metalness: 0.6,
    roughness: 0.4,
  });
  const fire = new MeshBasicMaterial({ color: "#ffb14a" });
  const jet = new MeshBasicMaterial({
    color: "#dff2f2",
    transparent: true,
    opacity: 0.6,
  });
  for (const s of [-1, 1]) {
    const bowl = new Mesh(new CylinderGeometry(0.42, 0.24, 0.3, 16), bronze);
    bowl.position.set(s * 5.9, FLOOR + 1.1, HALF_Z - 0.8);
    const leg = new Mesh(new CylinderGeometry(0.06, 0.16, 1, 8), bronze);
    leg.position.set(s * 5.9, FLOOR + 0.5, HALF_Z - 0.8);
    const flame = new Mesh(new SphereGeometry(0.24, 10, 8), fire);
    flame.scale.set(1, 1.3, 1);
    flame.position.set(s * 5.9, FLOOR + 1.35, HALF_Z - 0.8);
    root.add(bowl, leg, flame);
  }
  for (const r of ROOMS) {
    const ring = new Mesh(new TorusGeometry(0.2, 0.07, 8, 18), bronze);
    ring.position.set(r.x, FLOOR + 1.15, -HALF_Z + 0.1);
    const spout = new Mesh(
      new CylinderGeometry(0.07, 0.1, 1.5, 8).rotateX(0.75),
      jet,
    );
    spout.position.set(r.x, FLOOR + 0.55, -HALF_Z + 0.72);
    root.add(ring, spout);
  }
  // Steam over the hot water, less over the warm.
  const puff = new MeshLambertMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  });
  // Thinning out to nothing at its edge.
  puff.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
      diffuseColor.a *= facing * facing * facing;
      #include <opaque_fragment>`,
    );
  };
  const steam = new InstancedMesh(new SphereGeometry(1, 16, 12), puff, 30);
  steam.frustumCulled = false;
  root.add(steam);
  return { root, waters, steam };
}

/* ------------------------------------------------------------- bathers */

type Bather = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  sit?: boolean;
  who: Character;
  cloth: Color;
};
const face = (i: number): Character => ({
  name: "A bather",
  sex: "male",
  skin: [1, 3, 2, 0, 4][i % 5],
  face: (i * 5 + 3) % 6,
  hair: ["Hair_Buzzed", "Hair_Receding", "Hair_Curls", "Hair_Forward"][i % 4],
  hairColor: ["#2b1d14", "#7a7168", "#4a2f1c", "#c9c2b6", "#1d1512"][i % 5],
  origin: "",
});
const LINEN = ["#f1ece0", "#d9c9a8", "#b8786a", "#cfd6d2", "#e2d2a4"];
const BATHERS: Bather[] = (
  [
    [ROOM + 2.6, BED, -5.4, 0.5],
    [ROOM - 2.9, BED, -4.6, 1.2],
    [ROOM + 1.1, BED, -2.4, 2.9],
    [-2.7, BED, -5.2, 0.7],
    [2.2, BED, -3.6, -1.1],
    [-ROOM + 2.7, BED, -4.6, -0.6],
    [-ROOM - 5.1, FLOOR, 6.4, 2.3],
  ] as const
).map(([x, y, z, yaw], i) => ({
  x,
  y,
  z,
  yaw,
  who: face(i),
  cloth: new Color(LINEN[i % LINEN.length]),
}));

function Bathers() {
  const poses = useRef<Pose[]>(BATHERS.map(() => newPose()));
  return (
    <>
      {BATHERS.map((p, i) => (
        <group key={p.x} position={[p.x, p.y, p.z]} rotation-y={p.yaw}>
          <Citizen pose={poses.current[i]} character={p.who} cloth={p.cloth} />
        </group>
      ))}
    </>
  );
}

/** One bathing hall: three rooms, their pools and who is in them. */
export default function House({ baths, walk }: { baths: Baths; walk: Walk }) {
  const made = useMemo(() => build(baths, walk), [baths, walk]);
  const [inside, setInside] = useState(false);
  useEffect(() => {
    HALLS.ready = true;
    return () => {
      HALLS.ready = false;
      made.root.traverse((o) => {
        if (o instanceof Mesh && o.geometry !== unit) o.geometry.dispose();
      });
    };
  }, [made]);

  useFrame(({ clock }) => {
    const on = inBaths(PLAYER.x, PLAYER.z)?.id === baths.id;
    if (on !== inside) setInside(on);
    if (!on) return;
    const t = clock.elapsedTime;
    for (const { mesh, id } of made.waters) {
      const p = mesh.geometry.attributes.position;
      const stir = id === "hot" ? 0.03 : 0.018;
      for (let i = 0; i < p.count; i++)
        p.setY(
          i,
          stir * Math.sin(p.getX(i) * 1.7 + t * 1.6) +
            stir * Math.sin(p.getZ(i) * 2.3 - t * 1.2 + p.getX(i)),
        );
      p.needsUpdate = true;
    }
    for (let i = 0; i < made.steam.count; i++) {
      const hot = i < 24;
      const u = (t * (0.05 + (i % 5) * 0.008) + i * 0.137) % 1;
      const x = (hot ? ROOM : 0) + (((i * 2.39) % 1) - 0.5) * POOL.x * 1.9;
      const z = POOL.z0 + ((i * 1.71) % 1) * (POOL.z1 - POOL.z0);
      const r = (0.5 + 1.5 * u) * Math.min(1, 5 * u) * Math.min(1, 4 - 4 * u);
      made.steam.setMatrixAt(
        i,
        m.compose(
          at.set(x + 0.4 * Math.sin(t * 0.3 + i), WATER + u * 4.2, z),
          none,
          size.set(r, r * 0.7, r),
        ),
      );
    }
    made.steam.instanceMatrix.needsUpdate = true;
  });
  return (
    <primitive object={made.root}>
      {inside && (
        <Suspense fallback={null}>
          <Bathers />
        </Suspense>
      )}
    </primitive>
  );
}
