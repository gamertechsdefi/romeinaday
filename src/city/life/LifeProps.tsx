"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
} from "three";
import { getCity } from "../state/store";
import { blockProp, type PropBox } from "../walk/blocks";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";
import { objective } from "./objective";
import { BAKEHOUSE, lifePlaces, type Place } from "./places";
import { getLife } from "./store";

/** Props are shown for places this near. */
const SHOW = 160;

const MAT = {
  sack: new MeshStandardMaterial({ color: "#cdb88d", roughness: 1 }),
  wood: new MeshStandardMaterial({ color: "#7a5636", roughness: 0.9 }),
  bread: new MeshStandardMaterial({ color: "#b07a3e", roughness: 0.8 }),
  door: new MeshStandardMaterial({ color: "#3a2a20", roughness: 1 }),
  cloth: new MeshStandardMaterial({ color: "#9c4a36", roughness: 1 }),
  wicker: new MeshStandardMaterial({ color: "#a37a45", roughness: 1 }),
};
const GEO = {
  box: new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  loaf: new SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  modius: new CylinderGeometry(0.2, 0.17, 0.35, 12).translate(0, 0.175, 0),
  basket: new CylinderGeometry(0.27, 0.22, 0.1, 14),
};

function box(
  g: Object3D,
  mat: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const m = new Mesh(GEO.box, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

/** Each place's prop, in its own frame: +z is towards where the player stands. */
function propFor(p: Place) {
  const g = new Group();
  switch (p.kind) {
    case "barges":
      // Sacks heaped on the quay's edge, behind the porters' spot.
      for (let i = 0; i < 6; i++) {
        box(
          g,
          MAT.sack,
          (i % 3) * 0.7 - 0.7,
          Math.floor(i / 3) * 0.32,
          -1.6,
          0.62,
          0.32,
          0.4,
        );
      }
      break;
    case "measurers": {
      box(g, MAT.wood, 0, 0, -1.2, 1.8, 0.9, 0.8);
      const m = new Mesh(GEO.modius, MAT.wood);
      m.position.set(0.4, 0.9, -1.2);
      g.add(m);
      break;
    }
    case "bakery": {
      box(g, MAT.wood, 0, 0, -1.1, 1.6, 0.95, 0.6);
      for (let i = 0; i < 4; i++) {
        const l = new Mesh(GEO.loaf, MAT.bread);
        l.position.set(-0.5 + i * 0.33, 0.95, -1.1);
        g.add(l);
      }
      // An awning over the counter.
      box(g, MAT.cloth, 0, 2.3, -1.2, 2, 0.05, 1.2);
      if (p.id === BAKEHOUSE) {
        // Baskets stacked ready for the deliveries.
        for (let i = 0; i < 3; i++) {
          const b = new Mesh(GEO.basket, MAT.wicker);
          b.position.set(1.3, 0.05 + i * 0.1, -0.9);
          b.castShadow = true;
          g.add(b);
        }
      }
      break;
    }
    case "customer":
    case "insula":
      // A doorway in the wall, and a step.
      box(g, MAT.door, 0, 0, -1.14, 1.3, 2.4, 0.12);
      box(g, MAT.wood, 0, 0, -1.0, 1.6, 0.12, 0.5);
      break;
    default:
      return null;
  }
  g.rotation.y = p.yaw + Math.PI;
  return g;
}

/** What of them is solid; not the doorways, which lie flat on their walls. */
const SOLID: Partial<Record<Place["kind"], PropBox[]>> = {
  barges: [[0, -1.6, 2.05, 0.42, 0.64]],
  measurers: [[0, -1.2, 1.8, 0.8, 0.92]],
  bakery: [[0, -1.1, 1.6, 0.6, 0.97]],
};

/**
 * The places of a life, marked in the streets: sacks by the barges, the
 * measurers' table, bakers' counters, the insula's door; and a marker over
 * the place the HUD is pointing to.
 */
export default function LifeProps({ walk }: { walk: Walk }) {
  const made = useMemo(() => {
    const root = new Group();
    root.name = "life-props";
    const props: {
      place: Place;
      obj: Group;
      placed: boolean;
      off?: () => void;
    }[] = [];
    for (const place of lifePlaces()) {
      const obj = propFor(place);
      if (!obj) continue;
      obj.visible = false;
      root.add(obj);
      props.push({ place, obj, placed: false });
    }
    const marker = new Mesh(
      new ConeGeometry(0.35, 0.8, 4).rotateX(Math.PI),
      new MeshBasicMaterial({
        color: "#d9622f",
        depthTest: false,
        transparent: true,
        opacity: 0.9,
      }),
    );
    marker.renderOrder = 10;
    marker.visible = false;
    root.add(marker);
    return { root, props, marker };
  }, []);

  useEffect(
    () => () => {
      made.marker.geometry.dispose();
      (made.marker.material as MeshBasicMaterial).dispose();
    },
    [made],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new walk has none of the old one's blocks
  useEffect(() => {
    for (const p of made.props) {
      p.placed = false;
      p.off = undefined;
    }
  }, [made, walk]);

  useFrame((state) => {
    const { life, living } = getLife();
    made.root.visible = living && !!life;
    if (!life || !living) {
      // Not there to see: not there to bump into.
      for (const p of made.props) {
        p.off?.();
        p.off = undefined;
        p.placed = false;
      }
      return;
    }
    for (const p of made.props) {
      const near =
        Math.hypot(p.place.x - PLAYER.x, p.place.z - PLAYER.z) < SHOW;
      p.obj.visible = near;
      // Stand it on the paving, once its collision is there to find.
      if (near && !p.placed) {
        const y = walk.floor(
          p.place.x,
          groundAt(p.place.x, p.place.z) + 2,
          p.place.z,
          2,
          6,
        );
        if (y !== null) {
          p.obj.position.set(p.place.x, y, p.place.z);
          p.placed = true;
          p.off = blockProp(walk, p.obj, SOLID[p.place.kind] ?? []);
        } else p.obj.visible = false;
      }
    }
    const goal = objective(life, getCity().hour, PLAYER.x, PLAYER.z).place;
    const m = made.marker;
    if (!goal || Math.hypot(goal.x - PLAYER.x, goal.z - PLAYER.z) > 300) {
      m.visible = false;
      return;
    }
    const prop = made.props.find((p) => p.place === goal);
    const y = prop?.placed ? prop.obj.position.y : groundAt(goal.x, goal.z);
    m.visible = true;
    m.position.set(
      goal.x,
      y + 3.2 + Math.sin(state.clock.elapsedTime * 3) * 0.15,
      goal.z,
    );
    m.rotation.y += 0.03;
  });

  return <primitive object={made.root} />;
}
