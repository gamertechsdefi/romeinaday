"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  Color,
  Euler,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import type { Walk } from "../walk/physics";
import { DRIES, DROPS, dryUp, flow, STAINS } from "./blood";

const FRESH = new Color("#7a0c08");
const DRIED = new Color("#33110c");
/** The last seconds, in which a stain goes. */
const GOES = 12;

/** An uneven blot, drawn once: the only picture there is of it. */
function blot() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  if (g) {
    let seed = 5;
    const roll = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    g.fillStyle = "#fff";
    g.translate(64, 64);
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = ((i % 40) / 40) * Math.PI * 2;
      const r =
        38 +
        6 * Math.sin(a * 3 + 1) +
        5 * Math.sin(a * 5) +
        3 * Math.sin(a * 9);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
    for (let i = 0; i < 16; i++) {
      const a = roll() * Math.PI * 2;
      const d = 44 + roll() * 14;
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + roll() * 3.4, 0, 7);
      g.fill();
    }
  }
  return new CanvasTexture(c);
}

const m = new Matrix4();
const at = new Vector3();
const by = new Vector3();
const spin = new Quaternion();
const flat = new Euler(0, 0, 0, "XZY");
const none = new Quaternion();
const c = new Color();

/** Everything there is of it, in two draws; none at all when there is none. */
export default function Bleeding({ walk }: { walk: Walk }) {
  const made = useMemo(() => {
    const drops = new InstancedMesh(
      new SphereGeometry(1, 6, 5),
      new MeshStandardMaterial({ color: FRESH, roughness: 0.25 }),
      DROPS.length,
    );
    const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const fade = new InstancedBufferAttribute(
      new Float32Array(STAINS.length),
      1,
    );
    plane.setAttribute("fade", fade);
    // No shine: with the sky in it, it went pale on the pavement.
    const wet = new MeshLambertMaterial({
      alphaMap: blot(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    // Each blot fades by itself.
    wet.onBeforeCompile = (s) => {
      s.vertexShader =
        `attribute float fade;\nvarying float vFade;\n${s.vertexShader}`.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvFade = fade;",
        );
      s.fragmentShader = `varying float vFade;\n${s.fragmentShader}`.replace(
        "#include <alphamap_fragment>",
        "#include <alphamap_fragment>\ndiffuseColor.a *= vFade;",
      );
    };
    const stains = new InstancedMesh(plane, wet, STAINS.length);
    stains.setColorAt(0, FRESH);
    stains.receiveShadow = true;
    stains.renderOrder = 1;
    const root = new Group();
    root.name = "blood";
    for (const o of [drops, stains]) {
      o.frustumCulled = false;
      o.count = 0;
      o.visible = false;
      root.add(o);
    }
    return { root, drops, stains, fade, wet };
  }, []);
  useEffect(
    () => () => {
      dryUp();
      for (const o of [made.drops, made.stains]) {
        o.geometry.dispose();
        o.dispose();
      }
      made.wet.alphaMap?.dispose();
      made.wet.dispose();
      (made.drops.material as MeshStandardMaterial).dispose();
    },
    [made],
  );

  useFrame((_, delta) => {
    flow(Math.min(delta, 0.1), (x, y, z) => walk.floor(x, y, z, 0.6, 5));
    const { drops, stains, fade } = made;
    let n = 0;
    for (const d of DROPS) {
      if (d.t < 0) continue;
      // Drawn out along its way.
      const v = Math.hypot(d.vx, d.vy, d.vz);
      by.set(d.vx, d.vy, d.vz).normalize();
      spin.setFromUnitVectors(at.set(0, 1, 0), by);
      m.compose(
        at.set(d.x, d.y, d.z),
        spin,
        by.set(d.size, d.size * (1 + v * 0.16), d.size),
      );
      drops.setMatrixAt(n++, m);
    }
    drops.count = n;
    drops.visible = n > 0;
    if (n) drops.instanceMatrix.needsUpdate = true;

    n = 0;
    for (const s of STAINS) {
      if (s.t >= DRIES) continue;
      const w = s.size * 2.6 * (0.25 + 0.75 * (1 - Math.exp(-s.t / s.grows)));
      flat.set(Math.atan(s.sz), 0, -Math.atan(s.sx));
      spin.setFromEuler(flat);
      none.setFromAxisAngle(at.set(0, 1, 0), s.turn);
      m.compose(
        at.set(s.x, s.y + 0.012, s.z),
        spin.multiply(none),
        by.set(w, 1, w),
      );
      stains.setMatrixAt(n, m);
      stains.setColorAt(n, c.lerpColors(FRESH, DRIED, Math.min(1, s.t / 35)));
      fade.array[n] = 0.94 * Math.min(1, (DRIES - s.t) / GOES);
      n++;
    }
    stains.count = n;
    stains.visible = n > 0;
    if (!n) return;
    stains.instanceMatrix.needsUpdate = true;
    if (stains.instanceColor) stains.instanceColor.needsUpdate = true;
    fade.needsUpdate = true;
  });
  return <primitive object={made.root} />;
}
