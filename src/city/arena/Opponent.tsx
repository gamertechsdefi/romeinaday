"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Group } from "three";
import { SAND } from "../landmarks/colosseumPlan";
import { CITIZEN_URL, kitFor } from "../walk/body";
import { stands } from "../walk/contact";
import { PLAYER } from "../walk/player";
import { fightOf } from "./bout";
import { DUEL, foePose } from "./duel";
import { drive, equip } from "./fighters";
import { MOVES, makeBody } from "./performer";
import { RING } from "./ring";

const TRAINER = fightOf(1, 0).foe;
/** Between lessons he waits in the middle of the school's sand. */
const WAITING = {
  x: 2,
  z: 0,
  yaw: -Math.PI / 2,
  speed: 0,
  stroke: null,
  guard: 0,
  kneel: 0,
  raise: 0,
  struck: 0,
  armed: true,
};

/** The man a player fights: in the arena, or the trainer at the school. */
export default function Opponent() {
  const { scene, animations } = useGLTF(CITIZEN_URL);
  const made = useMemo(() => {
    const body = makeBody(kitFor(scene, "male", animations));
    const root = new Group();
    root.name = "duel";
    root.add(body.model);
    return { root, body };
  }, [scene, animations]);

  useEffect(() => {
    const b = made.body;
    for (const m of MOVES) {
      b.legs[m].play();
      b.arms[m].play();
    }
    return () => {
      b.mixer.stopAllAction();
    };
  }, [made]);

  useFrame((_, delta) => {
    const { root, body } = made;
    const { ring, fight } = DUEL;
    const at = RING[ring ?? "school"];
    root.visible = !!fight || Math.hypot(at.x - PLAYER.x, at.z - PLAYER.z) < 70;
    if (!root.visible) return;
    root.position.set(at.x, at.y - SAND, at.z);
    root.rotation.y = -at.rot;
    equip(body, fight?.foe ?? TRAINER);
    // Waiting, he is as solid as anyone; in a bout the walker sees to it.
    if (!fight) {
      const w = at.toWorld(WAITING.x, WAITING.z);
      stands("trainer", w.x, at.y, w.z, { pushes: false });
    }
    drive(body, fight ? foePose() : WAITING, Math.min(delta, 0.1));
  });
  return <primitive object={made.root} />;
}
