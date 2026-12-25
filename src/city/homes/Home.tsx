"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  type BufferGeometry,
  type CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
} from "three";
import { WINDOWS } from "../landmarks/vicus";
import { playNow } from "../play/state";
import { makeBroom } from "../walk/broom";
import type { Walk } from "../walk/physics";
import { LAMPS } from "../world/sun";
import { dustPicture, floorPicture, rugPicture, wallPicture } from "./finishes";
import {
  DOOR,
  DUST,
  DUST_R,
  HOME,
  inRoom,
  toWorld,
  VICUS,
  vicusGround,
} from "./plan";
import { type Home as HomeState, owns, type ThingId } from "./rules";
import { AT, homeNow, SWEEP_S, useHome } from "./state";

/** The inside of the player's house: its walls and floor as far as they have
 * been done up, what has been bought for it, and the dust. */

const unit = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const mat = (color: string, roughness = 0.8, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness });
const M = {
  wood: mat("#7a5232"),
  dark: mat("#4c321f"),
  straw: mat("#cdb06a", 1),
  linen: mat("#e9dfc8", 1),
  wool: mat("#8c2f2b", 1),
  blue: mat("#35566b", 1),
  clay: mat("#b26a42", 0.9),
  bronze: mat("#97703a", 0.4, 0.65),
  iron: mat("#4a4540", 0.6, 0.5),
  marble: mat("#ece5d6", 0.45),
  gilt: mat("#cda44c", 0.35, 0.7),
  stone: mat("#8b8276", 0.95),
  red: mat("#8e2f25", 0.8),
  bread: mat("#b07a3e"),
  olive: mat("#59652f", 0.6),
  water: mat("#5d8f96", 0.1),
  ember: new MeshBasicMaterial({ color: "#ff8a3c" }),
  flame: new MeshBasicMaterial({ color: "#ffc15e" }),
};

type Build = {
  g: Group;
  box: (
    m: Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => Mesh;
  /** Round: the radius at the foot, and at the top. */
  round: (
    m: Material,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    top?: number,
  ) => Mesh;
  ball: (
    m: Material,
    x: number,
    y: number,
    z: number,
    r: number,
    flat?: number,
  ) => Mesh;
  /** Not to be walked through: a box of this size there. */
  solid: (x: number, z: number, w: number, d: number, h: number) => void;
};

function builder(walk: Walk) {
  const g = new Group();
  const undo: (() => void)[] = [];
  const put = (
    geometry: BufferGeometry,
    m: Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const o = new Mesh(geometry, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    g.add(o);
    return o;
  };
  const b: Build = {
    g,
    box: (m, x, y, z, w, h, d) => {
      const o = put(unit, m, x, y, z);
      o.scale.set(w, h, d);
      return o;
    },
    round: (m, x, y, z, r, h, top = r) =>
      put(
        new CylinderGeometry(top, r, h, 18).translate(0, h / 2, 0),
        m,
        x,
        y,
        z,
      ),
    ball: (m, x, y, z, r, flat = 1) => {
      const o = put(new SphereGeometry(r, 14, 10), m, x, y, z);
      o.scale.y = flat;
      return o;
    },
    solid: (x, z, w, d, h) => {
      const at = inRoom(x, z);
      undo.push(
        walk.block(
          { ...at, y: vicusGround() + HOME.floor, yaw: -VICUS.rot },
          { w, h, d },
        ),
      );
    },
  };
  return { b, undo };
}

/* -------------------------------------------------------------- the room */

/** A wall's lining, with the same picture whatever is cut out of it. */
function lining(w: number, h: number, holes: Path[]) {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.lineTo(-w / 2, 0);
  s.holes = holes;
  const g = new ShapeGeometry(s);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h);
  return g;
}
function hole(x0: number, x1: number, y0: number, y1: number) {
  const p = new Path();
  p.moveTo(x0, y0);
  p.lineTo(x0, y1);
  p.lineTo(x1, y1);
  p.lineTo(x1, y0);
  p.lineTo(x0, y0);
  return p;
}
/** The light comes in by the door alone: the surfaces give a little back. */
function surface(map: CanvasTexture, roughness: number) {
  return new MeshStandardMaterial({
    map,
    roughness,
    emissive: "#ffffff",
    emissiveMap: map,
    emissiveIntensity: 0.16,
  });
}

function room(b: Build, level: number) {
  const { hx, hz, high } = HOME;
  const walls = surface(wallPicture(level), level === 3 ? 0.35 : 0.9);
  const line = (
    w: number,
    x: number,
    z: number,
    turn: number,
    holes: Path[] = [],
  ) => {
    const o = new Mesh(lining(w, high, holes), walls);
    o.position.set(x, 0, z);
    o.rotation.y = turn;
    o.receiveShadow = true;
    b.g.add(o);
  };
  line(hx * 2, 0, -hz + 0.012, 0);
  line(hz * 2, -hx + 0.012, 0, Math.PI / 2);
  line(hz * 2, hx - 0.012, 0, -Math.PI / 2);
  line(hx * 2, 0, hz - 0.012, Math.PI, [
    hole(-DOOR.w / 2, DOOR.w / 2, 0.001, DOOR.h),
    ...WINDOWS.x.map((x) =>
      hole(x - WINDOWS.half, x + WINDOWS.half, WINDOWS.y0, WINDOWS.y1),
    ),
  ]);
  const floor = new Mesh(
    new PlaneGeometry(hx * 2, hz * 2).rotateX(-Math.PI / 2),
    surface(floorPicture(level), level > 1 ? 0.35 : 0.9),
  );
  floor.position.y = 0.012;
  floor.receiveShadow = true;
  b.g.add(floor);

  // The ceiling: beams, then boards, then painted and gilded panels.
  const above = [M.dark, M.wood, M.linen, M.marble][level];
  b.box(above, 0, high - 0.04, 0, hx * 2, 0.03, hz * 2);
  if (level < 2)
    for (let i = 0; i < 6; i++)
      b.box(M.dark, 0, high - 0.24, -hz + 0.8 + i * 1.6, hx * 2, 0.2, 0.18);
  else {
    const line2 = level === 3 ? M.gilt : M.red;
    for (let i = 0; i <= 5; i++)
      b.box(line2, -hx + i * 2, high - 0.14, 0, 0.14, 0.1, hz * 2);
    for (let i = 0; i <= 4; i++)
      b.box(line2, 0, high - 0.14, -hz + i * 2.3, hx * 2, 0.1, 0.14);
    if (level === 3)
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++)
          b.ball(
            M.gilt,
            -hx + 1 + i * 2,
            high - 0.05,
            -hz + 1.15 + j * 2.3,
            0.24,
            0.4,
          );
  }
  if (level > 0) {
    const skirt = level === 3 ? M.marble : M.wood;
    b.box(skirt, 0, 0, -hz + 0.05, hx * 2, 0.16, 0.08);
    for (const s of [-1, 1])
      b.box(skirt, s * (hx - 0.05), 0, 0, 0.08, 0.16, hz * 2);
  }
  if (level === 3)
    for (const [x, z] of [
      [-hx + 0.16, -hz + 0.16],
      [hx - 0.16, -hz + 0.16],
      [-hx + 0.16, hz - 0.16],
      [hx - 0.16, hz - 0.16],
    ]) {
      b.box(M.marble, x, 0, z, 0.32, high, 0.32);
      b.box(M.gilt, x, high - 0.5, z, 0.42, 0.24, 0.42);
      b.box(M.gilt, x, 0.16, z, 0.38, 0.1, 0.38);
    }
}

/* ------------------------------------------------------------- the things */

const THINGS: Record<ThingId, (b: Build) => void> = {
  lamps(b) {
    // A tall stand with three lamps, by the back wall; one more by the door.
    const lamp = (x: number, y: number, z: number) => {
      b.ball(M.bronze, x, y, z, 0.075, 0.55);
      b.ball(M.flame, x + 0.07, y + 0.07, z, 0.026, 1.9);
    };
    for (const [x, z] of [
      [-0.5, -4.1],
      [4.45, 1.5],
    ]) {
      b.round(M.bronze, x, 0, z, 0.2, 0.05, 0.14);
      b.round(M.bronze, x, 0.05, z, 0.025, 1.45);
      b.box(M.bronze, x, 1.45, z, 0.56, 0.03, 0.05);
      for (const s of [-1, 0, 1]) lamp(x + s * 0.24, 1.53, z);
      b.solid(x, z, 0.3, 0.3, 1.5);
    }
  },
  jar(b) {
    const x = 4.35;
    const z = 3.7;
    b.round(M.clay, x, 0, z, 0.22, 0.25, 0.4);
    b.round(M.clay, x, 0.25, z, 0.4, 0.5, 0.36);
    b.round(M.clay, x, 0.75, z, 0.36, 0.2, 0.2);
    b.round(M.clay, x, 0.95, z, 0.24, 0.05);
    // A bronze basin on a stand beside it.
    b.round(M.dark, x, 0, z - 1, 0.09, 0.72, 0.07);
    b.round(M.bronze, x, 0.72, z - 1, 0.14, 0.16, 0.34);
    b.round(M.water, x, 0.865, z - 1, 0.31, 0.01);
    b.solid(x, z - 0.45, 0.8, 1.6, 1);
  },
  brazier(b) {
    const x = 3.9;
    const z = -3.2;
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        b.round(M.bronze, x + s * 0.25, 0, z + t * 0.25, 0.03, 0.5);
    b.round(M.bronze, x, 0.48, z, 0.3, 0.16, 0.4);
    b.round(M.ember, x, 0.62, z, 0.34, 0.02);
    for (let i = 0; i < 7; i++)
      b.ball(
        i % 2 ? M.ember : M.iron,
        x + Math.sin(i * 2.4) * 0.2,
        0.65,
        z + Math.cos(i * 2.4) * 0.2,
        0.06,
        0.7,
      );
    // The pot over it.
    b.round(M.iron, x, 0.72, z, 0.12, 0.17, 0.19);
    b.solid(x, z, 0.8, 0.8, 0.95);
  },
  rug(b) {
    const map = rugPicture();
    const o = new Mesh(
      new PlaneGeometry(3.3, 2.3).rotateX(-Math.PI / 2),
      surface(map, 1),
    );
    o.position.set(-0.4, 0.022, 0.9);
    o.receiveShadow = true;
    b.g.add(o);
  },
  shrine(b) {
    // A little temple front on the back wall, its lamp always lit.
    const x = 1.7;
    const z = -HOME.hz + 0.28;
    b.box(M.marble, x, 0, z, 1.1, 0.95, 0.5);
    b.box(M.marble, x, 0.95, z, 1.25, 0.08, 0.6);
    b.box(M.red, x, 1.03, z - 0.18, 0.95, 0.95, 0.06);
    for (const s of [-1, 1])
      b.round(M.marble, x + s * 0.46, 1.03, z + 0.14, 0.05, 0.95);
    b.box(M.marble, x, 1.98, z, 1.2, 0.12, 0.52);
    const gable = new Mesh(
      new CylinderGeometry(0.01, 0.62, 0.32, 4, 1).rotateY(Math.PI / 4),
      M.marble,
    );
    gable.scale.z = 0.45;
    gable.position.set(x, 2.26, z);
    b.g.add(gable);
    // The two spirits of the house, in bronze.
    for (const s of [-1, 1]) {
      b.round(M.bronze, x + s * 0.2, 1.03, z, 0.055, 0.28, 0.04);
      b.ball(M.bronze, x + s * 0.2, 1.38, z, 0.045);
    }
    b.ball(M.clay, x, 1.07, z + 0.16, 0.05, 0.6);
    b.ball(M.flame, x, 1.13, z + 0.16, 0.022, 2);
    b.solid(x, z, 1.2, 0.55, 2);
  },
  table(b) {
    // A low table with a couch behind it, cushioned at one end.
    b.round(M.wood, 3, 0.56, -0.6, 0.56, 0.05);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = b.round(
        M.bronze,
        3 + Math.cos(a) * 0.36,
        0,
        -0.6 + Math.sin(a) * 0.36,
        0.05,
        0.56,
        0.025,
      );
      leg.castShadow = true;
    }
    b.box(M.dark, 4.35, 0.22, -0.6, 0.95, 0.12, 2.3);
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        b.round(M.bronze, 4.35 + s * 0.4, 0, -0.6 + t * 1.05, 0.045, 0.24);
    b.box(M.blue, 4.35, 0.34, -0.6, 0.9, 0.16, 2.2);
    b.box(M.dark, 4.35, 0.34, -1.78, 0.95, 0.42, 0.1);
    b.ball(M.wool, 4.35, 0.6, -1.5, 0.24, 0.6);
    b.ball(M.linen, 4.35, 0.56, 0.25, 0.2, 0.55);
    b.solid(4.35, -0.6, 0.95, 2.3, 0.55);
    b.solid(3, -0.6, 0.9, 0.9, 0.6);
  },
  bed(b) {
    const { x, z } = { x: -3.7, z: -3.9 };
    b.box(M.dark, x, 0.2, z, 2.3, 0.1, 1.1);
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        b.round(M.bronze, x + s * 1.05, 0, z + t * 0.45, 0.05, 0.24);
    b.box(M.linen, x, 0.3, z, 2.2, 0.17, 1.02);
    b.box(M.wool, x + 0.55, 0.335, z, 1.12, 0.145, 1.08);
    b.box(M.dark, x - 1.13, 0.2, z, 0.08, 0.75, 1.12);
    b.ball(M.linen, x - 0.82, 0.5, z, 0.27, 0.35);
    b.solid(x, z, 2.35, 1.12, 0.5);
  },
  mill(b) {
    // Two stones and a handle, a sack of grain, a bowl of flour.
    const x = -4.2;
    const z = 3.4;
    b.box(M.wood, x, 0, z, 0.9, 0.5, 0.9);
    b.round(M.stone, x, 0.5, z, 0.36, 0.14);
    b.round(M.stone, x, 0.65, z, 0.34, 0.16, 0.3);
    b.round(M.dark, x + 0.24, 0.81, z, 0.022, 0.22);
    b.round(M.straw, x + 0.75, 0, z + 0.2, 0.24, 0.5, 0.17);
    b.round(M.clay, x + 0.7, 0, z - 0.4, 0.1, 0.1, 0.18);
    b.ball(M.linen, x + 0.7, 0.09, z - 0.4, 0.14, 0.4);
    b.solid(x, z, 0.95, 0.95, 0.85);
  },
};

/** What there is before anything is bought. */
function found(b: Build, h: HomeState) {
  if (!owns(h, "bed")) {
    b.box(M.straw, -3.7, 0, -3.9, 2.1, 0.17, 0.95);
    b.box(M.linen, -3.2, 0.172, -3.9, 1.1, 0.03, 0.98);
    b.ball(M.straw, -4.5, 0.2, -3.9, 0.2, 0.5);
    b.solid(-3.7, -3.9, 2.1, 0.95, 0.18);
  }
  if (!owns(h, "table")) {
    // A crate for a table and a stool.
    b.box(M.wood, 3, 0, -0.6, 0.8, 0.52, 0.6);
    b.box(M.dark, 3, 0.52, -0.6, 0.86, 0.04, 0.66);
    b.box(M.wood, 3.85, 0.36, -0.6, 0.42, 0.05, 0.42);
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        b.box(M.wood, 3.85 + s * 0.16, 0, -0.6 + t * 0.16, 0.05, 0.36, 0.05);
    b.solid(3, -0.6, 0.86, 0.66, 0.56);
  }
  // Supper: a loaf, a bowl of olives, a cup.
  const top = owns(h, "table") ? 0.61 : 0.56;
  b.ball(M.bread, 2.85, top + 0.05, -0.55, 0.13, 0.55);
  b.round(M.clay, 3.16, top, -0.45, 0.05, 0.06, 0.1);
  for (let i = 0; i < 5; i++)
    b.ball(
      M.olive,
      3.16 + Math.sin(i * 1.9) * 0.045,
      top + 0.06,
      -0.45 + Math.cos(i * 1.9) * 0.045,
      0.018,
    );
  b.round(M.clay, 3.1, top, -0.78, 0.03, 0.1, 0.045);

  // The strongbox, bound in iron.
  b.box(M.wood, -4.55, 0, 0.9, 0.62, 0.46, 0.95);
  b.box(M.dark, -4.55, 0.46, 0.9, 0.66, 0.1, 1);
  for (const t of [-0.32, 0.32])
    b.box(M.iron, -4.55, 0, 0.9 + t, 0.67, 0.57, 0.07);
  b.box(M.bronze, -4.23, 0.3, 0.9, 0.04, 0.14, 0.16);
  b.solid(-4.55, 0.9, 0.66, 1, 0.56);
}

const SHARED = new Set<Material>(Object.values(M));
function dispose(g: Group) {
  g.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    if (m.geometry !== unit) m.geometry.dispose();
    const of = m.material as MeshStandardMaterial;
    if (SHARED.has(of)) return;
    of.map?.dispose();
    of.dispose();
  });
}

export default function Home({ walk }: { walk: Walk }) {
  const home = useHome();
  const key = `${home.level}:${home.things.join()}`;

  // Built again only when something is bought, not when it is swept.
  const made = useMemo(() => {
    const g = new Group();
    const at = toWorld(HOME.x, HOME.z);
    g.name = "home";
    g.position.set(at.x, vicusGround() + HOME.floor, at.z);
    g.rotation.y = -VICUS.rot;
    return { g, inside: null as Group | null };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the key says it
  useEffect(() => {
    const { b, undo } = builder(walk);
    room(b, home.level);
    found(b, home);
    for (const id of home.things) THINGS[id](b);
    made.g.add(b.g);
    made.inside = b.g;
    return () => {
      made.g.remove(b.g);
      for (const u of undo) u();
      dispose(b.g);
    };
  }, [walk, made, key]);

  // The dust, a patch at a time; and the broom in its corner.
  const loose = useMemo(() => {
    const map = dustPicture();
    const g = new Group();
    const patches = DUST.map(([x, z], i) => {
      const o = new Mesh(
        new PlaneGeometry(DUST_R * 2.1, DUST_R * 1.8).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({
          map,
          transparent: true,
          depthWrite: false,
          side: DoubleSide,
        }),
      );
      o.position.set(x, 0.034, z);
      o.rotation.y = i * 1.3;
      o.renderOrder = 1;
      g.add(o);
      return o;
    });
    const broom = makeBroom();
    broom.position.set(1.62, 0, HOME.hz - 0.2);
    broom.rotation.set(0.1, 0, -0.06);
    g.add(broom);
    return { g, patches, broom, map };
  }, []);
  useEffect(
    () => () => {
      loose.map.dispose();
      for (const p of loose.patches) p.geometry.dispose();
    },
    [loose],
  );

  useFrame(() => {
    const { dust, things } = homeNow();
    const sweeping = playNow().mode === "sweep";
    loose.broom.visible = !sweeping;
    loose.patches.forEach((p, i) => {
      p.visible = (dust & (1 << i)) !== 0;
      const gone = sweeping && AT.patch === i ? Math.min(1, AT.t / SWEEP_S) : 0;
      (p.material as MeshBasicMaterial).opacity = 1 - gone;
      p.scale.setScalar(1 - 0.35 * gone);
    });
    // After dark the room is as light as its lamps; by day, as its door.
    const lit = things.includes("lamps") ? 0.34 : 0.1;
    const glow = 0.16 + (lit - 0.16) * Math.min(1, LAMPS.value);
    made.inside?.traverse((o) => {
      const m = (o as Mesh).material as MeshStandardMaterial | undefined;
      if (m?.emissiveMap) m.emissiveIntensity = glow;
    });
  });

  return (
    <primitive object={made.g}>
      <primitive object={loose.g} />
    </primitive>
  );
}
