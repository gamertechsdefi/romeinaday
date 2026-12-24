"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { WATER_LEVEL } from "../data/layout";
import { getCity } from "../state/store";
import { BARGES } from "./barges";
import {
  BARGE_ROUTE,
  LANE_DOWN,
  LANE_UP,
  MOORING,
  QUAY,
  QUAY_INNER,
  QUAY_OUTER,
  QUAY_TOP,
  type RiverPoint,
} from "./quay";

const MAX_UP = 26;
const MAX_DOWN = 18;
const MAX_MOORED = 16;
/** Towing speed, a little quicker than life so the river visibly moves. */
const UP_SPEED = 1.6;
const DOWN_SPEED = 2.6;

function painted(g: BufferGeometry, color: string, base = 0.75) {
  const geo = g.index ? g.toNonIndexed() : g;
  const c = new Color(color);
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  geo.computeBoundingBox();
  const y0 = geo.boundingBox?.min.y ?? 0;
  const y1 = geo.boundingBox?.max.y ?? 1;
  for (let i = 0; i < n; i++) {
    const t = (geo.attributes.position.getY(i) - y0) / (y1 - y0 || 1);
    const k = base + (1 - base) * t;
    colors.set([c.r * k, c.g * k, c.b * k], i * 3);
  }
  geo.setAttribute("color", new BufferAttribute(colors, 3));
  geo.deleteAttribute("uv");
  return geo;
}

/** A river barge, its bow at +z: a flat hull, pinched at both ends, and the towing mast. */
function hullGeometry() {
  const hull = new BoxGeometry(4.6, 1.7, 19, 1, 1, 4);
  const p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    if (Math.abs(z) > 9) p.setX(i, p.getX(i) * 0.35);
    if (Math.abs(z) > 9 && p.getY(i) > 0) p.setY(i, p.getY(i) + 0.5);
  }
  hull.translate(0, 0.35, 0);
  const mast = new BoxGeometry(0.22, 7, 0.22);
  mast.translate(0, 4.5, 4.5);
  return mergeGeometries([
    painted(hull, "#5b4530", 0.6),
    painted(mast, "#4a3828"),
  ]);
}

/** Sacks of grain heaped amidships. */
function cargoGeometry() {
  const a = new BoxGeometry(3.4, 0.9, 5.2);
  a.translate(0, 1.6, -3.4);
  const b = new BoxGeometry(3.2, 0.8, 4.6);
  b.translate(0, 1.55, 2.4);
  return mergeGeometries([painted(a, "#cdb88d"), painted(b, "#c4ae83")]);
}

/** The Emporium's stone quay, along the bank below the Aventine. */
function quayGeometry() {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < QUAY.length; i++) {
    const p = QUAY[i];
    const at = (d: number, y: number) =>
      pos.push(p.x + p.nx * d, y, p.z + p.nz * d);
    // Face down to the water, then the paving, inner and outer edge.
    at(QUAY_INNER, WATER_LEVEL - 3);
    at(QUAY_INNER, QUAY_TOP);
    at(QUAY_OUTER, QUAY_TOP);
    if (i > 0) {
      const a = (i - 1) * 3;
      const b = i * 3;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
      idx.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
    }
  }
  // Wind the paving to face up, whichever bank the quay is on.
  if (QUAY.length > 1) {
    const [a, b] = QUAY;
    const tx = b.x - a.x;
    const tz = b.z - a.z;
    if (tz * a.nx - tx * a.nz < 0) {
      for (let i = 0; i < idx.length; i += 3) {
        [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Cumulative distance along the barges' route. */
const ROUTE_LENGTH: number[] = (() => {
  const out = [0];
  for (let i = 1; i < BARGE_ROUTE.length; i++) {
    const a = BARGE_ROUTE[i - 1];
    const b = BARGE_ROUTE[i];
    out.push(out[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return out;
})();
const TOTAL = ROUTE_LENGTH[ROUTE_LENGTH.length - 1];

function along(s: number): RiverPoint {
  let lo = 0;
  let hi = ROUTE_LENGTH.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ROUTE_LENGTH[mid] <= s) lo = mid;
    else hi = mid;
  }
  return BARGE_ROUTE[lo];
}

const dummy = new Object3D();

function place(
  mesh: InstancedMesh,
  i: number,
  x: number,
  z: number,
  heading: number,
  scale: number,
) {
  dummy.position.set(x, WATER_LEVEL - 0.4, z);
  dummy.rotation.set(0, heading, 0);
  dummy.scale.setScalar(scale);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}

function build() {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
  });
  const hullGeo = hullGeometry();
  const cargoGeo = cargoGeometry();
  const max = MAX_UP + MAX_DOWN + MAX_MOORED;
  const hulls = new InstancedMesh(hullGeo, material, max);
  const cargo = new InstancedMesh(cargoGeo, material, MAX_UP + MAX_MOORED);
  for (const m of [hulls, cargo]) {
    m.count = 0;
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = true;
  }
  const quay = quayGeometry();
  const stone = new MeshStandardMaterial({ color: "#c2b59a", roughness: 0.9 });
  return { hulls, cargo, hullGeo, cargoGeo, material, quay, stone };
}

/** The grain barges on the Tiber, and the quay where they unload. */
export default function Boats() {
  const built = useMemo(build, []);

  useEffect(
    () => () => {
      built.hullGeo.dispose();
      built.cargoGeo.dispose();
      built.material.dispose();
      built.hulls.dispose();
      built.cargo.dispose();
      built.quay.dispose();
      built.stone.dispose();
    },
    [built],
  );

  useFrame((state) => {
    const e = getCity().economy;
    const onRiver = e.transit.reduce((a, b) => a + b, 0);
    const up = Math.min(MAX_UP, Math.round(onRiver / 36_000));
    const down = Math.min(MAX_DOWN, Math.round(up * 0.7));
    const moored = Math.min(MAX_MOORED, Math.round(e.today.delivered / 20_000));
    const time = state.clock.elapsedTime;
    const { hulls, cargo } = built;
    let h = 0;
    let c = 0;

    const sail = (
      count: number,
      speed: number,
      lane: number,
      upstream: boolean,
      laden: boolean,
    ) => {
      for (let i = 0; i < count; i++) {
        // Evenly spaced along the route, all moving together.
        const u = ((((time * speed) / TOTAL + i / count) % 1) + 1) % 1;
        const s = upstream ? u * TOTAL : (1 - u) * TOTAL;
        const p = along(s);
        // Grow in from nothing and shrink away at the ends of the route.
        const ends = Math.min(s, TOTAL - s);
        const scale = Math.min(1, ends / 60);
        const dir = upstream ? -1 : 1;
        const heading = Math.atan2(p.tx * dir, p.tz * dir);
        const x = p.x + p.nx * lane;
        const z = p.z + p.nz * lane;
        BARGES[h] = { x, z, yaw: heading };
        place(hulls, h++, x, z, heading, scale);
        if (laden) place(cargo, c++, x, z, heading, scale);
      }
    };
    sail(up, UP_SPEED, LANE_UP, true, true);
    sail(down, DOWN_SPEED, LANE_DOWN, false, false);

    // Tied up along the quay, unloading.
    for (let i = 0; i < moored; i++) {
      const p = QUAY[Math.floor(((i + 0.5) / MAX_MOORED) * QUAY.length)];
      const x = p.x + p.nx * MOORING;
      const z = p.z + p.nz * MOORING;
      const heading = Math.atan2(-p.tx, -p.tz);
      BARGES[h] = { x, z, yaw: heading };
      place(hulls, h++, x, z, heading, 1);
      place(cargo, c++, x, z, heading, 1);
    }

    BARGES.length = Math.min(BARGES.length, h);
    hulls.count = h;
    cargo.count = c;
    hulls.instanceMatrix.needsUpdate = true;
    cargo.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <primitive object={built.hulls} />
      <primitive object={built.cargo} />
      <mesh
        geometry={built.quay}
        material={built.stone}
        receiveShadow
        userData={{ solid: true }}
      />
    </>
  );
}
