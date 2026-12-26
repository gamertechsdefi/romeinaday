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
import { DECK, SKY } from "../balloon/flight";
import { AFT } from "../boat/boat";
import { FLEET } from "../boat/fleet";
import { DODGE_S } from "../crime/moves";
import { DOWN_S } from "../crime/rules";
import { isThief } from "../crime/state";
import { inHome } from "../homes/plan";
import type { Character } from "../life/model";
import {
  isAsleep,
  placeOf,
  type Remote,
  remote,
  type Sample,
  useSeen,
} from "../net/presence";
import { FLAG } from "../net/protocol";
import { dropHorse, herd } from "../ride/herd";
import { SADDLE } from "../ride/horse";
import { ABROAD, AFOOT, easeAside } from "../ride/steer";
import { swims } from "../swim/place";
import Citizen, { newPose } from "./Citizen";
import { HORSE_BODY } from "./contact";

/** A line said stays over the speaker's head this long, ms. */
const SAID_FOR = 6000;

/** Other players are in the way, but do not push, and can be squeezed past. */
const PLAYERS = { pushes: false, soft: true };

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

  useEffect(
    () => () => {
      ABROAD.delete(id);
      dropHorse(id);
      FLEET.delete(id);
      SKY.delete(id);
    },
    [id],
  );

  useFrame((_, dt) => {
    const g = group.current;
    const rr = remote(id);
    if (!g || !rr) return;
    const s = placeOf(rr, at.current);
    // Everyone is at home in the same house: nobody is in another's.
    if (!s || isAsleep(s) || inHome(s.x, s.z)) {
      g.visible = false;
      ABROAD.delete(id);
      dropHorse(id);
      FLEET.delete(id);
      SKY.delete(id);
      return;
    }
    g.visible = true;
    // Round the carts; and seen by whoever else is in the street.
    const street =
      !swims(s.y) && (s.flags & (FLAG.airborne | FLAG.sitting)) === 0;
    const mounted = (s.flags & FLAG.riding) !== 0;
    const { aside } = rr;
    const { x, z } = aside;
    easeAside({ ...s, x: s.x - x, z: s.z - z }, mounted, street, aside, dt);
    s.x += aside.x - x;
    s.z += aside.z - z;
    if (street)
      ABROAD.set(id, {
        x: s.x,
        z: s.z,
        yaw: s.yaw,
        pace: s.speed,
        turn: 0,
        fore: mounted ? HORSE_BODY.fore : 0,
        aft: mounted ? HORSE_BODY.aft : 0,
        r: mounted ? HORSE_BODY.r : AFOOT.r,
      });
    else ABROAD.delete(id);
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.yaw;
    const p = pose.current;
    p.speed = s.speed;
    const three = FLAG.airborne | FLAG.riding | FLAG.sitting;
    const balloon = (s.flags & three) === three;
    p.airborne = (s.flags & FLAG.airborne) !== 0 && !balloon;
    p.swim = swims(s.y);
    const boat =
      (s.flags & FLAG.riding) !== 0 &&
      (s.flags & FLAG.sitting) !== 0 &&
      !balloon;
    p.sit = (s.flags & FLAG.sitting) !== 0 && !boat && !balloon;
    p.load = (s.flags & FLAG.sack) !== 0;
    p.basket = (s.flags & FLAG.basket) !== 0;
    // On horseback: their horse under them, and they rise with it.
    const riding = (s.flags & FLAG.riding) !== 0 && !boat && !balloon;
    if (boat) {
      // They stand at its stern.
      const go = Math.min(1, s.speed / 3);
      const was = FLEET.get(id)?.oar ?? 0;
      const round = was + dt * (1.2 + s.speed) * Math.min(1, go * 3);
      FLEET.set(id, {
        x: s.x + Math.sin(s.yaw) * AFT,
        z: s.z + Math.cos(s.yaw) * AFT,
        yaw: s.yaw,
        speed: s.speed,
        oar: round,
      });
      p.oar = { round, go };
      p.speed = 0;
    } else {
      FLEET.delete(id);
      p.oar = null;
    }
    if (balloon) {
      SKY.set(id, { x: s.x, y: s.y - DECK, z: s.z, yaw: s.yaw, burn: 0.4 });
      p.speed = 0;
      p.swim = false;
    } else SKY.delete(id);
    p.ride = riding ? 1 : 0;
    p.gallop = Math.min(1, Math.max(0, (s.speed - 5) / 4));
    p.lift = 0;
    p.strike = rr.struck;
    p.weapon = rr.weapon;
    p.move = rr.move;
    p.run = rr.run;
    p.block = rr.guard;
    const sprung = (Date.now() - rr.dodged) / (DODGE_S * 1000);
    p.dodge = sprung < 1 ? { t: sprung, x: 0, z: -1 } : null;
    p.fallen = Date.now() - rr.fell < DOWN_S * 1000;
    if (riding) {
      const horse = herd().put(id, s, rr.who.n, dt);
      p.lift = SADDLE + horse.rise;
      p.tilt = horse.tilt;
    } else dropHorse(id);
    tag.sprite.position.y = 2.25 + p.lift;
    const said =
      rr.said && Date.now() - rr.said.at < SAID_FOR ? rr.said.text : null;
    const name = isThief(id)
      ? `${rr.who.name} · has your money`
      : s.flags & FLAG.wanted
        ? `${rr.who.name} · wanted`
        : rr.who.name;
    tag.draw(name, said);
  });

  return (
    <group ref={group}>
      <primitive object={tag.sprite} position={[0, 2.25, 0]} />
      <Suspense fallback={null}>
        <Citizen pose={pose.current} character={character} touch={PLAYERS} />
      </Suspense>
    </group>
  );
}

/** The nearest other players in the same instance of the city. */
export default function Others() {
  const seen = useSeen();
  return (
    <>
      {seen.map((id) => (
        <Other key={id} id={id} />
      ))}
    </>
  );
}
