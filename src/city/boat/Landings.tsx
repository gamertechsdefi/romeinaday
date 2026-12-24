"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
} from "three";
import { ripple } from "../swim/ripples";
import { PLAYER } from "../walk/player";
import { FLEET } from "./fleet";
import { DECK, type Landing, landings, mooring } from "./place";
import { makeSkiff, poseSkiff, type Skiff } from "./skiff";

const SHOW = 240;
const WOOD = new MeshStandardMaterial({ color: "#7b5a3a", roughness: 0.95 });
const DARK = new MeshStandardMaterial({ color: "#4d3724", roughness: 0.95 });

/** The jetty's planks and posts, in the landing's own frame: +z is out. */
function deck(l: Landing) {
  const g = new Group();
  const unit = new BoxGeometry(1, 1, 1);
  const n = Math.round(l.long / 0.5);
  const planks = new InstancedMesh(unit, WOOD, n);
  const m = new Matrix4();
  for (let i = 0; i < n; i++)
    planks.setMatrixAt(
      i,
      m
        .makeScale(DECK.w, 0.12, l.long / n - 0.04)
        .setPosition(0, DECK.top - 0.06, -((i + 0.5) * l.long) / n),
    );
  const pairs = Math.max(2, Math.ceil(l.long / 4));
  const posts = new InstancedMesh(
    new CylinderGeometry(0.11, 0.13, 6, 7),
    DARK,
    pairs * 2,
  );
  for (let i = 0; i < pairs; i++)
    for (const s of [0, 1])
      posts.setMatrixAt(
        i * 2 + s,
        m.makeTranslation(
          (s ? 1 : -1) * (DECK.w / 2 - 0.05),
          DECK.top - 2.55,
          -0.2 - i * 3.6,
        ),
      );
  for (const p of [planks, posts]) {
    p.castShadow = true;
    p.receiveShadow = true;
    g.add(p);
  }
  return g;
}

/** The boatmen's landings, with skiffs tied up, and every skiff in use. */
export default function Landings() {
  const made = useMemo(() => {
    const root = new Group();
    root.name = "landings";
    const spots = landings().map((l) => {
      const g = new Group();
      g.visible = false;
      root.add(g);
      if (l.long > 0) {
        const d = deck(l);
        d.position.set(l.x, 0, l.z);
        d.rotation.y = l.yaw;
        g.add(d);
      }
      return { l, g, tied: [] as Skiff[] };
    });
    return { root, spots, used: new Map<string, Skiff>(), wake: 0 };
  }, []);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    for (const s of made.spots) {
      s.g.visible = Math.hypot(s.l.x - PLAYER.x, s.l.z - PLAYER.z) < SHOW;
      if (!s.g.visible) continue;
      if (!s.tied.length)
        for (let i = 0; i < 2; i++) {
          const k = makeSkiff();
          s.g.add(k.root);
          s.tied.push(k);
        }
      s.tied.forEach((k, i) => {
        const at = mooring(s.l, i ? -1 : 1);
        // Taken out, or its berth taken.
        k.root.visible = ![...FLEET.values()].some(
          (b) => Math.hypot(b.x - at.x, b.z - at.z) < 4,
        );
        poseSkiff(k, { ...at, speed: 0 }, null, t + i);
      });
    }
    for (const [id, k] of made.used)
      if (!FLEET.has(id)) {
        made.root.remove(k.root);
        made.used.delete(id);
      }
    made.wake -= dt;
    const wash = made.wake <= 0;
    if (wash) made.wake = 0.55;
    for (const [id, b] of FLEET) {
      let k = made.used.get(id);
      if (!k) {
        k = makeSkiff();
        made.used.set(id, k);
        made.root.add(k.root);
      }
      poseSkiff(k, b, b.oar, t);
      if (wash && b.speed > 0.7)
        for (const s of [-1, 1])
          ripple(
            b.x + Math.sin(b.yaw) * 1.6 + Math.cos(b.yaw) * 0.6 * s,
            b.z + Math.cos(b.yaw) * 1.6 - Math.sin(b.yaw) * 0.6 * s,
            0.6 + 0.35 * b.speed,
          );
    }
  });
  return <primitive object={made.root} />;
}
