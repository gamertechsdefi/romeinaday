"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CylinderGeometry, Group } from "three";
import { bleed, mark } from "../fx/blood";
import { SAND } from "../landmarks/colosseumPlan";
import { CITIZEN_URL, kitFor } from "../walk/body";
import { PLAYER } from "../walk/player";
import { DUEL } from "./duel";
import { drive, equip } from "./fighters";
import { METAL } from "./gear";
import { blend, gait, MOVES, makeBody, piece } from "./performer";
import { ARENA_AT, inArena, toWorld } from "./place";
import Stands from "./Stands";
import { colosseumSeats } from "./seating";
import { type Bout, focusAt, nowOn, poseAt, umpireAt } from "./show";
import { FIGHT, showTime } from "./state";
import WallBoards from "./WallBoards";

/**
 * The fights in the Colosseum, played on this device alone: the pair on the
 * sand and the umpire, where show.ts says they are at this moment, and the
 * stands round them.
 */

export default function Arena() {
  const { scene, animations } = useGLTF(CITIZEN_URL);
  const made = useMemo(() => {
    const kit = kitFor(scene, "male", animations);
    const pair = [makeBody(kit), makeBody(kit)] as const;
    const umpire = makeBody(kit);
    // The umpire's stick, to part them with.
    umpire.weapon.add(
      piece(
        new CylinderGeometry(0.014, 0.014, 1.3, 6).rotateX(Math.PI / 2),
        METAL.wood,
        0,
        0,
        0.35,
      ),
    );
    const root = new Group();
    root.name = "fighters";
    root.add(pair[0].model, pair[1].model, umpire.model);
    return { pair, umpire, root };
  }, [scene, animations]);

  // Clips stop on cleanup and start again here, for development's strict
  // mode, which mounts twice.
  useEffect(() => {
    const bodies = [...made.pair, made.umpire];
    for (const b of bodies)
      for (const m of MOVES) {
        b.legs[m].play();
        b.arms[m].play();
      }
    return () => {
      for (const b of bodies) b.mixer.stopAllAction();
      FIGHT.on = false;
    };
  }, [made]);

  /** How far into which bout the blows have been shown. */
  const shownTo = useRef<{ bout: Bout | null; t: number }>({
    bout: null,
    t: 0,
  });
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const on = inArena(PLAYER.x, PLAYER.z);
    // The sand is the player's own while they fight.
    const free = on && DUEL.ring !== "arena";
    made.root.visible = free;
    FIGHT.on = free;
    if (!free) return;
    const { bout, t } = nowOn(showTime());
    for (const side of [0, 1] as const) {
      const b = made.pair[side];
      equip(b, bout.fighters[side]);
      drive(b, poseAt(bout, side, t), dt);
    }
    // Hits since the frame before draw blood; not those missed meanwhile.
    const was = shownTo.current;
    shownTo.current = { bout, t };
    if (was.bout === bout && t - was.t < 0.5)
      for (const w of bout.blows) {
        if (w.result !== "hit" || w.at <= was.t || w.at > t) continue;
        const p = poseAt(bout, w.by, t);
        const q = poseAt(bout, w.by === 0 ? 1 : 0, t);
        const [px, pz] = toWorld(p.x, p.z);
        const [qx, qz] = toWorld(q.x, q.z);
        const d = Math.hypot(qx - px, qz - pz) || 1;
        const y = ARENA_AT.y + SAND;
        const last = w === bout.blows.at(-1);
        bleed(
          qx,
          y + 1.2,
          qz,
          (qx - px) / d,
          (qz - pz) / d,
          last ? 1.5 : 0.9,
          y,
        );
        if (last) mark(qx, y, qz, 0.2, 4);
      }

    const u = umpireAt(bout, t);
    const { walk, jog, rest } = gait(u.speed);
    const b = made.umpire;
    blend(b, "legs", { walk, jog, idle: rest }, dt, u.speed);
    blend(b, "arms", { walk, jog, idle: rest }, dt, u.speed);
    b.mixer.update(dt);
    b.model.position.set(u.x, SAND, u.z);
    b.model.rotation.y = u.yaw;

    // For the camera.
    const look = focusAt(bout, t);
    const [x, z] = toWorld(look.x, look.z);
    FIGHT.x = x;
    FIGHT.y = ARENA_AT.y + SAND;
    FIGHT.z = z;
  });

  return (
    <group
      position={[ARENA_AT.x, ARENA_AT.y, ARENA_AT.z]}
      rotation-y={-ARENA_AT.rot}
    >
      <primitive object={made.root} />
      <Stands venue="colosseum" seats={colosseumSeats} />
      <WallBoards />
    </group>
  );
}
