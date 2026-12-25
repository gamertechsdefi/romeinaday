"use client";

import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  Box3,
  BoxGeometry,
  type Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import { AQUEDUCTS } from "../data/city";
import { FOOTPRINTS } from "../data/footprints";
import { LANDMARK_BY_ID } from "../data/landmarks";
import { Builder, MATERIALS } from "../kit/builder";
import { pickPerson } from "../people/picker";
import { city, getCity } from "../state/store";
import { markSolid } from "../walk/solid";
import { groundAt } from "../world/heightfield";
import { aqueducts } from "./aqueducts";
import { circusMaximus, colosseum, marcellus, pompey, stadium } from "./arenas";
import { artifact } from "./artifact";
import { capitolium, fora, forum, palatine } from "./heart";
import { ludusMagnus } from "./ludus";
import {
  caracalla,
  castra,
  claudius,
  diocletian,
  mausoleumOfAugustus,
  mausoleumOfHadrian,
  pantheon,
  venusRoma,
} from "./monuments";
import { balloonPad, vicus } from "./vicus";

/** How to build each monument, by footprint id. */
const BUILDERS: Record<string, (b: Builder) => void> = {
  artifact,
  balloon: balloonPad,
  vicus,
  forum,
  fora,
  colosseum,
  ludus: ludusMagnus,
  "venus-roma": venusRoma,
  palatine,
  circus: circusMaximus,
  capitolium,
  marcellus,
  pantheon,
  stadium,
  pompey,
  hadrian: mausoleumOfHadrian,
  augustus: mausoleumOfAugustus,
  caracalla,
  diocletian,
  castra,
  claudius,
};

/**
 * Pointer picking tests invisible boxes, not the monuments' hundreds of
 * thousands of triangles.
 */
const PROXY = new MeshBasicMaterial({ visible: false });
const noRaycast = () => {};

function addProxy(group: Group, box: Box3) {
  const size = box.getSize(new Vector3());
  const proxy = new Mesh(new BoxGeometry(size.x, size.y, size.z), PROXY);
  box.getCenter(proxy.position);
  proxy.name = `${group.name}:pick`;
  group.add(proxy);
  return proxy;
}

/** Make a built monument pickable as a whole through one bounding box. */
function makePickable(group: Group) {
  const box = new Box3();
  for (const o of group.children) {
    const m = o as Mesh;
    if (!m.isMesh) continue;
    m.raycast = noRaycast;
    m.geometry.computeBoundingBox();
    if (m.geometry.boundingBox) box.union(m.geometry.boundingBox);
  }
  if (!box.isEmpty()) addProxy(group, box);
}

/** The aqueducts get a slab per straight run of arches instead. */
function makeAqueductsPickable(group: Group) {
  for (const o of group.children) (o as Mesh).raycast = noRaycast;
  for (const a of AQUEDUCTS) {
    for (let i = 1; i < a.points.length; i++) {
      const [x0, z0] = a.points[i - 1];
      const [x1, z1] = a.points[i];
      const length = Math.hypot(x1 - x0, z1 - z0);
      const base = Math.min(groundAt(x0, z0), groundAt(x1, z1));
      const top = Math.max(groundAt(x0, z0), groundAt(x1, z1)) + a.rise0 + 6;
      const proxy = new Mesh(new BoxGeometry(length, top - base, 24), PROXY);
      proxy.position.set((x0 + x1) / 2, (base + top) / 2, (z0 + z1) / 2);
      proxy.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      proxy.name = `aqueducts:pick:${a.id}:${i}`;
      group.add(proxy);
    }
  }
}

/**
 * In the streets the monuments are walked on and bumped into (see
 * walk/physics): all but their trees and water. Call before the pick proxies
 * are added, which are not solid.
 */
function makeSolid(group: Group) {
  for (const o of group.children) {
    const m = o as Mesh;
    if (!m.isMesh) continue;
    if (m.material === MATERIALS.foliage || m.material === MATERIALS.water) {
      continue;
    }
    markSolid(m);
  }
}

function build() {
  const started = performance.now();
  const groups: Group[] = [];
  for (const f of FOOTPRINTS) {
    const make = BUILDERS[f.id];
    if (!make) continue;
    const b = new Builder();
    make(b);
    const g = b.build(f.id);
    // The ground under each footprint is levelled to this height.
    g.position.set(f.x, groundAt(f.x, f.z), f.z);
    g.rotation.y = -f.rot;
    g.userData.landmark = f.id;
    makeSolid(g);
    // The museum and New Street are entered on foot, not picked from the sky
    // like a monument.
    if (LANDMARK_BY_ID.has(f.id)) makePickable(g);
    groups.push(g);
  }
  const b = new Builder();
  aqueducts(b);
  const aq = b.build("aqueducts");
  aq.userData.landmark = "aqueducts";
  makeSolid(aq);
  makeAqueductsPickable(aq);
  groups.push(aq);
  return { groups, ms: Math.round(performance.now() - started) };
}

function setCursor(cursor: string) {
  document.body.style.cursor = cursor;
}

function over(e: ThreeEvent<PointerEvent>) {
  // On foot, monuments are walked into, not picked.
  if (getCity().walking) return;
  e.stopPropagation();
  const id = e.eventObject.userData.landmark as string;
  city.hover(id, e.nativeEvent.clientX, e.nativeEvent.clientY);
  setCursor("pointer");
}

function out(e: ThreeEvent<PointerEvent>) {
  const id = e.eventObject.userData.landmark as string;
  setCursor("");
  city.hoverOut(id);
}

function click(e: ThreeEvent<MouseEvent>) {
  // A drag that happened to end on a monument is a camera move, not a pick.
  if (e.delta > 6 || getCity().walking) return;
  e.stopPropagation();
  // Someone standing in front of the monument is picked first.
  if (pickPerson(e.nativeEvent.clientX, e.nativeEvent.clientY)) return;
  city.select(e.eventObject.userData.landmark as string);
}

/** The great monuments and the aqueducts. */
export default function Landmarks() {
  const built = useMemo(build, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      let triangles = 0;
      let meshes = 0;
      for (const g of built.groups) {
        g.traverse((o) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          meshes++;
          triangles += m.geometry.attributes.position.count / 3;
        });
      }
      console.info("landmarks", { ms: built.ms, meshes, triangles });
    }
    return () => {
      for (const g of built.groups) {
        g.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh) m.geometry.dispose();
        });
      }
      setCursor("");
    };
  }, [built]);

  return built.groups.map((g) => (
    // biome-ignore lint/a11y/noStaticElementInteractions: a three.js object, not DOM; the monument list is the accessible route
    <primitive
      key={g.name}
      object={g}
      onPointerOver={over}
      onPointerMove={over}
      onPointerOut={out}
      onClick={click}
    />
  ));
}
