"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Group, Vector3 } from "three";
import { ARENA_AT, inArena } from "../arena/place";
import { AWAY, nowOn, VERDICT } from "../arena/show";
import { FIGHT, showTime } from "../arena/state";
import {
  FLOOR,
  museumGround,
  toWorld as museumToWorld,
  toYaw,
} from "../artifact/plan";
import { raceOn } from "../circus/car";
import { CIRCUS_AT, inCircus } from "../circus/place";
import { OFF } from "../circus/race";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { BOX, GRAND, makeBox, THRONE } from "./box";
import { makeXeus, type Xeus, type XeusDo } from "./figure";
import { ARENA_BOX, type BoxAt, CIRCUS_BOX } from "./place";
import { HOST, XEUS } from "./state";

/**
 * Xeus The Great, wherever the player may meet him: receiving visitors in
 * the museum, and in his box at the Colosseum and the Circus. He is made
 * when first needed, and only the nearest of him is ever drawn.
 */

const SHOW = 90;
/** He greets people a little turned, the way he was painted. */
const PROFILE = 0.42;
/** The camera's place before the throne: the side he was painted from. */
const STAND = { side: -2.5, up: 0.42, out: 3.4 };

const from = new Vector3();
const to = new Vector3();

type Seat = {
  group: Group;
  xeus: Xeus;
  dispose: () => void;
};

function enthrone(
  venue: { x: number; y: number; z: number; rot: number },
  box: BoxAt,
): Seat {
  const made = makeBox(box.foot);
  const xeus = makeXeus(true);
  xeus.root.scale.setScalar(GRAND);
  xeus.root.position.set(0, THRONE.y, THRONE.z);
  xeus.root.rotation.y = box.turn;
  const stand = new Group().add(made.root, xeus.root);
  stand.position.set(box.x, box.y, box.z);
  stand.rotation.y = box.face > 0 ? 0 : Math.PI;
  const group = new Group().add(stand);
  group.position.set(venue.x, venue.y, venue.z);
  group.rotation.y = -venue.rot;
  group.updateMatrixWorld(true);
  return {
    group,
    xeus,
    dispose() {
      made.dispose();
      xeus.dispose();
    },
  };
}

const ease = (x: number) => {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
};
const between = (t: number, a: number, b: number) =>
  ease((t - a) / 0.6) * (1 - ease((t - b) / 0.8));

/** What he does at the fights, `t` seconds in, and whether all look at him. */
function atFights(): [Omit<XeusDo, "yaw" | "pitch">, boolean] {
  const { bout, t } = nowOn(showTime());
  const over = t - bout.end;
  return [
    {
      raise: Math.max(between(over, VERDICT - 0.9, AWAY + 1), between(t, 2, 5)),
    },
    over > 2.6 && over < AWAY - 0.7,
  ];
}

function atRaces(): [Omit<XeusDo, "yaw" | "pitch">, boolean] {
  const { race, t } = raceOn();
  const won = t - race.home[race.order[0]];
  return [
    {
      raise: Math.max(between(t, OFF - 5, OFF + 0.4), between(won, 1.5, 6)),
      cloth: t < OFF ? "held" : t < OFF + 3 ? t - OFF : undefined,
    },
    t > OFF - 5 && t < OFF + 0.9,
  ];
}

export default function Emperor({ walk }: { walk: Walk }) {
  const made = useMemo(() => {
    const root = new Group();
    root.name = "emperor";
    return {
      root,
      host: null as Xeus | null,
      seats: {} as { arena?: Seat; circus?: Seat },
    };
  }, []);

  useEffect(
    () => () => {
      XEUS.look = false;
      made.root.clear();
      made.host?.dispose();
      made.seats.arena?.dispose();
      made.seats.circus?.dispose();
      made.host = null;
      made.seats = {};
    },
    [made],
  );

  // For tests in development: hide him, and see what he costs.
  useEffect(() => {
    if (process.env.NODE_ENV !== "production")
      (window as unknown as { __xeus: Group }).__xeus = made.root;
  }, [made]);

  // He and his boxes can be bumped into.
  useEffect(() => {
    const host = museumToWorld(HOST.x, HOST.z);
    walk.block(
      { ...host, y: museumGround() + FLOOR, yaw: 0 },
      { w: 0.8, h: 2.1, d: 0.8 },
    );
    const { half, deep } = BOX;
    for (const [at, box] of [
      [ARENA_AT, ARENA_BOX],
      [CIRCUS_AT, CIRCUS_BOX],
    ] as const) {
      from
        .set(box.x, 0, box.z - (box.face * deep) / 2)
        .applyAxisAngle(to.set(0, 1, 0), -at.rot);
      walk.block(
        {
          x: at.x + from.x,
          y: at.y + box.y - box.foot,
          z: at.z + from.z,
          yaw: -at.rot,
        },
        { w: half * 2, h: box.foot + 5, d: deep },
      );
    }
  }, [walk]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const time = state.clock.elapsedTime;
    const { x, z } = PLAYER;

    const at = museumToWorld(HOST.x, HOST.z);
    const near = Math.hypot(x - at.x, z - at.z) < SHOW;
    if (near && !made.host) {
      made.host = makeXeus(false);
      made.root.add(made.host.root);
    }
    const host = made.host;
    if (host) {
      host.root.visible = near;
      if (near) {
        // Half turned to the door, his head following whoever comes in.
        const yaw = toYaw(-0.35, 1);
        host.root.position.set(at.x, museumGround() + FLOOR + 0.03, at.z);
        host.root.rotation.y = yaw;
        const way = Math.atan2(x - at.x, z - at.z) - yaw;
        const turn = Math.atan2(Math.sin(way), Math.cos(way));
        host.update(time, dt, {
          yaw: Math.abs(turn) < 1.9 ? turn * 0.9 + PROFILE : 0,
          pitch: 0,
          raise: 0,
        });
      }
    }

    const inside = inArena(x, z) ? "arena" : inCircus(x, z) ? "circus" : null;
    XEUS.look = false;
    if (inside && !made.seats[inside]) {
      const seat =
        inside === "arena"
          ? enthrone(ARENA_AT, ARENA_BOX)
          : enthrone(CIRCUS_AT, CIRCUS_BOX);
      made.seats[inside] = seat;
      made.root.add(seat.group);
    }
    for (const id of ["arena", "circus"] as const) {
      const seat = made.seats[id];
      if (!seat) continue;
      seat.group.visible = id === inside;
      if (id !== inside) continue;
      const [doing, look] = id === "arena" ? atFights() : atRaces();
      const { root } = seat.xeus;
      // He follows the show; and looks out over it when it is his moment.
      to.set(FIGHT.x, FIGHT.y + 1, FIGHT.z);
      root.worldToLocal(to);
      seat.xeus.update(time, dt, {
        ...doing,
        yaw: look ? -0.12 : Math.atan2(to.x, to.z),
        pitch: look ? 0 : Math.atan2(to.y - 1.2, Math.hypot(to.x, to.z)),
      });
      XEUS.look = look;
      from.set(STAND.side, 1.2 + STAND.up, STAND.out);
      root.localToWorld(from).toArray(XEUS.eye);
      to.set(-0.05, 1.12, 0);
      root.localToWorld(to).toArray(XEUS.at);
    }
  });

  return <primitive object={made.root} />;
}
