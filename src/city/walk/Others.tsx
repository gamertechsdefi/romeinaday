"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import {
  CanvasTexture,
  type Group,
  LinearFilter,
  Sprite,
  SpriteMaterial,
} from "three";
import type { Character } from "../life/model";
import {
  isAsleep,
  nameOf,
  placeOf,
  type Remote,
  remote,
  type Sample,
  useSeen,
} from "../net/presence";
import { FLAG } from "../net/protocol";
import Citizen, { newPose } from "./Citizen";
import { PLAYER } from "./player";

/** At most this many other players drawn in full, the nearest. */
const MOST = 24;
/** A line said stays over the speaker's head this long, ms. */
const SAID_FOR = 6000;

/** A name, and under it the last thing said, drawn on a canvas for a sprite. */
function makeTag() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  const sprite = new Sprite(
    new SpriteMaterial({ map: texture, depthWrite: false, transparent: true }),
  );
  sprite.scale.set(2.4, 0.6, 1);
  sprite.renderOrder = 5;
  let drawn = "";
  const draw = (name: string, said: string | null) => {
    const key = `${name}\n${said ?? ""}`;
    if (key === drawn) return;
    drawn = key;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.textAlign = "center";
    if (said) {
      const text = said.length > 48 ? `${said.slice(0, 47)}…` : said;
      g.font = "26px Georgia, serif";
      const w = Math.min(500, g.measureText(text).width + 28);
      g.fillStyle = "rgba(244, 236, 220, 0.92)";
      g.beginPath();
      g.roundRect(256 - w / 2, 8, w, 44, 10);
      g.fill();
      g.fillStyle = "#2b2118";
      g.fillText(text, 256, 39);
    }
    g.font = "600 30px Georgia, serif";
    g.lineWidth = 6;
    g.strokeStyle = "rgba(43, 33, 24, 0.75)";
    g.strokeText(name, 256, 100);
    g.fillStyle = "#f4ecdc";
    g.fillText(name, 256, 100);
    texture.needsUpdate = true;
  };
  return { sprite, draw };
}

function Other({ id }: { id: string }) {
  const group = useRef<Group>(null);
  const pose = useRef(newPose());
  const at = useRef<Sample>({
    t: 0,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    flags: 0,
  });
  const r = remote(id) as Remote | undefined;
  const who = r?.who;
  const character = useMemo<Character | null>(
    () => (who ? { name: who.name, origin: "", ...who.look } : null),
    [who],
  );
  const tag = useMemo(() => makeTag(), []);
  useEffect(
    () => () => {
      tag.sprite.material.map?.dispose();
      tag.sprite.material.dispose();
    },
    [tag],
  );

  useFrame(() => {
    const g = group.current;
    const rr = remote(id);
    if (!g || !rr) return;
    const s = placeOf(rr, at.current);
    if (!s || isAsleep(s)) {
      g.visible = false;
      return;
    }
    g.visible = true;
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.yaw;
    const p = pose.current;
    p.speed = s.speed;
    p.airborne = (s.flags & FLAG.airborne) !== 0;
    p.sit = (s.flags & FLAG.sitting) !== 0;
    p.load = (s.flags & FLAG.sack) !== 0;
    p.basket = (s.flags & FLAG.basket) !== 0;
    const said =
      rr.said && Date.now() - rr.said.at < SAID_FOR ? rr.said.text : null;
    tag.draw(rr.who?.name ?? nameOf(id) ?? "", said);
  });

  return (
    <group ref={group}>
      <primitive object={tag.sprite} position={[0, 2.25, 0]} />
      <Suspense fallback={null}>
        <Citizen pose={pose.current} character={character} />
      </Suspense>
    </group>
  );
}

/** The other players in sight, in the same instance of the city. */
export default function Others() {
  const seen = useSeen();
  const near = useMemo(() => {
    const at: Sample = { t: 0, x: 0, y: 0, z: 0, yaw: 0, speed: 0, flags: 0 };
    return seen
      .map((id) => {
        const r = remote(id);
        const s = r ? placeOf(r, at) : null;
        return { id, d: s ? Math.hypot(s.x - PLAYER.x, s.z - PLAYER.z) : 1e9 };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, MOST)
      .map((o) => o.id);
  }, [seen]);
  return (
    <>
      {near.map((id) => (
        <Other key={id} id={id} />
      ))}
    </>
  );
}
