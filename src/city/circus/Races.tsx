"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Quaternion,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { aim, type Body, blend, makeBody, piece } from "../arena/performer";
import Stands from "../arena/Stands";
import {
  CLOTHES,
  FEET_FORWARD,
  type Sitter,
  shuffle,
  sitter,
  steady,
} from "../arena/seating";
import { FIGHT } from "../arena/state";
import {
  CURVE_X,
  GATES_X,
  ROWS,
  TRACK,
  TRACK_Y,
} from "../landmarks/circusPlan";
import { CITIZEN_URL, kitFor, restyle } from "../walk/body";
import { PLAYER } from "../walk/player";
import { CIRCUS_BOX, taken } from "../xeus/place";
import { CAR, raceOn } from "./car";
import { driveAt } from "./drive";
import { makeHorses } from "./horses";
import { CIRCUS_AT, circusToWorld, FINISH_X, inCircus } from "./place";
import { OFF, raceFocus, runAt, TEAMS, teamAt } from "./race";
import TrackBoards from "./TrackBoards";
import { behindBoard } from "./track";

/**
 * The chariot races, run on this device alone: teams, drivers and dust where
 * race.ts says they are at this moment, and the stands along the track.
 */

/* ------------------------------------------------------------- the stands */

const FANS = 20_000;
const COLOURS = TEAMS.map((t) => new Color(t.color));

/** Thickest by the finish, where the player sits, and in the teams' colours. */
function circusSeats() {
  const roll = steady(11);
  const all: Sitter[] = [];
  const half = TRACK.width / 2;
  const straight = CURVE_X - GATES_X - 6;
  for (const row of ROWS) {
    if (row.first) continue;
    const o = half + row.front + row.depth * 0.45;
    const bend = Math.PI * o;
    const round = 2 * straight + bend;
    for (let s = 0; s < round; s += 0.62) {
      let x: number;
      let z: number;
      let yaw: number;
      if (s < straight) {
        x = CURVE_X - s;
        z = o;
        yaw = Math.PI;
      } else if (s < 2 * straight) {
        x = CURVE_X - (s - straight);
        z = -o;
        yaw = 0;
      } else {
        const a = (s - 2 * straight) / o;
        x = CURVE_X + o * Math.sin(a);
        z = o * Math.cos(a);
        yaw = Math.atan2(-Math.sin(a), -Math.cos(a));
      }
      if (taken(CIRCUS_BOX, x, z) || behindBoard(x, row.y, z)) continue;
      const far = Math.abs(x - FINISH_X);
      const full = far < 55 ? 0.55 : far < 120 ? 0.32 : 0.12;
      if (roll() > full) continue;
      // Each team's followers sit together, among everyone else.
      const block = Math.floor((x + 400) / 23 + row.bank * 1.7) % 4;
      const plain = CLOTHES[row.bank];
      const c =
        roll() < 0.5
          ? COLOURS[block]
          : plain[Math.floor(roll() * plain.length)];
      all.push(
        sitter(
          { x, y: row.y, z },
          yaw,
          { fore: 0.45 * row.depth + FEET_FORWARD, drop: row.rise },
          c,
          // Here men and women sat together.
          0.4,
          roll,
        ),
      );
    }
  }
  return shuffle(all, roll).slice(0, FANS);
}

/* ------------------------------------------------------------- the chariot */

const WOOD = new MeshStandardMaterial({ color: "#6d4a2c", roughness: 0.85 });
const LEATHER = new MeshStandardMaterial({
  color: "#3b2618",
  roughness: 0.7,
  side: DoubleSide,
});
const REINS = new LineBasicMaterial({ color: "#2b1c12" });

const WHEEL = 0.4;
/** From the axle to the horses' middles, and between them. */
const AHEAD = 2.75;
const ABREAST = 0.82;
const FLOOR = 0.52;

const wheelShape = () =>
  mergeGeometries([
    new TorusGeometry(WHEEL, 0.035, 6, 22).rotateY(Math.PI / 2).toNonIndexed(),
    new CylinderGeometry(0.06, 0.06, 0.14, 8)
      .rotateZ(Math.PI / 2)
      .toNonIndexed(),
    ...[0, 1, 2].map((k) =>
      new CylinderGeometry(0.018, 0.018, WHEEL * 2, 5)
        .rotateX((k * Math.PI) / 3)
        .toNonIndexed(),
    ),
  ]);

/** Padded leather, close to the skull, down over the ears and the nape. */
const CAP = (() => {
  const g = new LatheGeometry(
    [
      [0.119, -0.05],
      [0.127, -0.046],
      [0.125, 0.02],
      [0.128, 0.032],
      [0.128, 0.044],
      [0.121, 0.056],
      [0.1, 0.105],
      [0.06, 0.137],
      [0.001, 0.147],
    ].map(([x, y]) => new Vector2(x, y)),
    28,
  ).scale(1, 1, 1.14);
  const p = g.attributes.position;
  // Cut away over the face.
  for (let i = 0; i < p.count; i++) {
    const front = Math.max(0, p.getZ(i) / Math.hypot(p.getX(i), p.getZ(i)));
    if (p.getY(i) < 0.032)
      p.setY(i, p.getY(i) + (0.032 - p.getY(i)) * Math.min(1, front * 2.2));
  }
  g.computeVertexNormals();
  return g;
})();

type Team = {
  root: Group;
  /** The car alone, which tips over when a wheel goes. */
  car: Group;
  wheels: [Mesh, Mesh];
  driver: Body;
};

function makeTeam(i: number, driver: Body): Team {
  const shell = new MeshStandardMaterial({
    color: TEAMS[i].color,
    roughness: 0.55,
    side: DoubleSide,
  });
  const car = new Group();
  car.add(
    piece(new BoxGeometry(0.86, 0.05, 0.74), WOOD, 0, FLOOR, -0.05),
    // The curved front, waist high.
    piece(
      new CylinderGeometry(0.46, 0.42, 0.62, 16, 1, true, -1.75, 3.5),
      shell,
      0,
      FLOOR + 0.32,
      -0.02,
    ),
    piece(
      new TorusGeometry(0.46, 0.022, 6, 18, 3.5)
        .rotateX(-Math.PI / 2)
        .rotateY(-Math.PI / 2 - 1.75 + Math.PI),
      WOOD,
      0,
      FLOOR + 0.63,
      -0.02,
    ),
    piece(
      new CylinderGeometry(0.03, 0.03, 1.36, 6).rotateZ(Math.PI / 2),
      WOOD,
      0,
      WHEEL,
      0,
    ),
  );
  const wheel = wheelShape();
  const wheels: [Mesh, Mesh] = [
    piece(wheel, WOOD, -0.68, WHEEL, 0),
    piece(wheel, WOOD, 0.68, WHEEL, 0),
  ];
  car.add(...wheels);

  const root = new Group().add(car);
  // The pole, the yoke across the middle pair, and the traces.
  const pole = new CylinderGeometry(0.03, 0.035, 2.9, 6)
    .rotateX(Math.PI / 2 - 0.27)
    .translate(0, 0.86, 1.72);
  root.add(
    piece(pole, WOOD),
    piece(
      new CylinderGeometry(0.03, 0.03, ABREAST * 1.5, 6).rotateZ(Math.PI / 2),
      LEATHER,
      0,
      1.5,
      AHEAD + 0.36,
    ),
  );
  for (let h = 0; h < 4; h++) {
    const x = (h - 1.5) * ABREAST;
    root.add(
      piece(
        new TorusGeometry(0.31, 0.022, 5, 16).scale(0.9, 1.12, 1),
        LEATHER,
        x,
        1.16,
        AHEAD + 0.4,
      ),
    );
  }
  const reins: number[] = [];
  for (let h = 0; h < 4; h++) {
    const x = (h - 1.5) * ABREAST;
    const hand = h < 2 ? -0.1 : 0.1;
    for (const side of [-0.06, 0.06]) {
      reins.push(hand, FLOOR + 1.08, 0.36, x + side, 1.62, AHEAD + 0.95);
      reins.push(x + side, 1.62, AHEAD + 0.95, x + side, 1.52, AHEAD + 1.38);
    }
  }
  const lines = new BufferGeometry();
  lines.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(reins), 3),
  );
  root.add(new LineSegments(lines, REINS));

  // The driver: a tunic in the team's colour, and a leather cap.
  restyle(driver.model.children[0], {
    cloth: new Color(TEAMS[i].color),
    trim: "plain",
    straps: true,
    skin: 1 + (i % 4),
    face: (i * 5 + 1) % 6,
    stubble: 0.4,
    hair: "Hair_Buzzed",
    hairColor: "#2b1d14",
    beard: false,
  });
  driver.helmet.add(piece(CAP, LEATHER, 0, 0, -0.012));
  root.add(driver.model);
  return { root, car, wheels, driver };
}

/* ---------------------------------------------------------------- the dust */

const PUFFS = 22;
/** Seconds between one puff and the next behind a chariot. */
const PUFF_EVERY = 0.11;

const matrix = new Matrix4();
const place = new Matrix4();
const spot = new Vector3();
const size = new Vector3();
const quat = new Quaternion();
const UP = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);

/** Thins out to nothing at its edge, so that no puff has an outline. */
function dustLook() {
  const look = new MeshLambertMaterial({
    color: "#d8c39a",
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  look.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      float facing = abs(dot(normal, normalize(vViewPosition)));
      diffuseColor.a *= facing * facing * facing;`,
    );
  };
  look.customProgramCacheKey = () => "race-dust";
  return look;
}

export default function Races() {
  const { scene, animations } = useGLTF(CITIZEN_URL);
  const made = useMemo(() => {
    const kit = kitFor(scene, "male", animations);
    const teams = TEAMS.map((_, i) => makeTeam(i, makeBody(kit)));
    const horses = makeHorses(16);
    const dust = new InstancedMesh(
      new IcosahedronGeometry(1, 2),
      dustLook(),
      4 * PUFFS,
    );
    dust.frustumCulled = false;
    const line = new Mesh(
      new BoxGeometry(0.9, 0.02, TRACK.width / 2 - 5),
      new MeshStandardMaterial({ color: "#f1ece0", roughness: 1 }),
    );
    line.position.set(FINISH_X, TRACK_Y + 0.01, TRACK.width / 4 + 2);
    line.receiveShadow = true;
    const root = new Group();
    root.name = "races";
    root.add(line, horses.root, dust, ...teams.map((t) => t.root));
    const trail = {
      at: -1,
      of: [] as { n: number; x: number; z: number; speed: number }[],
    };
    return { teams, horses, dust, root, coats: -1, trail };
  }, [scene, animations]);

  // Clips stop on cleanup and start again here, for development's strict
  // mode, which mounts twice.
  useEffect(() => {
    for (const { driver } of made.teams) {
      driver.legs.idle.play();
      driver.arms.idle.play();
    }
    return () => {
      for (const { driver } of made.teams) driver.mixer.stopAllAction();
      FIGHT.on = false;
      FIGHT.wide = 0;
      FIGHT.roams = false;
    };
  }, [made]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const on = inCircus(PLAYER.x, PLAYER.z);
    made.root.visible = on;
    FIGHT.on = on;
    FIGHT.wide = on ? 4 : 0;
    FIGHT.roams = on;
    if (!on) return;
    const { race, t, mine } = raceOn();
    // The player's own car is where they drive it, and they stand in it.
    const own = mine === null ? null : driveAt(CAR.d);
    if (own && dt > 0) {
      const newest = Math.floor(t / PUFF_EVERY);
      if (newest !== made.trail.at) {
        made.trail.at = newest;
        made.trail.of.unshift({ n: newest, ...own, speed: CAR.d.v });
        made.trail.of.length = Math.min(PUFFS, made.trail.of.length);
      }
    }
    if (made.coats !== race.id) {
      made.coats = race.id;
      made.horses.coats(race.id * 7);
    }

    for (let i = 0; i < 4; i++) {
      const team = made.teams[i];
      const ours = own && i === mine;
      const p = ours ? { ...own, speed: CAR.d.v } : teamAt(race, i, t);
      const s = ours ? CAR.d.s : runAt(race, i, t);
      team.driver.model.visible = !ours;
      const broken =
        race.wreck?.team === i && t > race.wreck.at ? t - race.wreck.at : 0;
      const fall = Math.min(1, broken / 0.5);
      team.root.position.set(p.x, TRACK_Y, p.z);
      team.root.rotation.y = p.yaw;
      // It shakes at speed; and drops on its axle when the wheel goes.
      const shake = Math.min(1, p.speed / 14) * 0.02;
      team.car.position.y = shake * Math.sin(t * 31 + i) - 0.1 * fall;
      team.car.rotation.z =
        shake * Math.sin(t * 23 + i * 2) +
        0.5 * fall +
        (ours ? 0.12 * CAR.d.knock * Math.sin(t * 37) : 0);
      for (const w of team.wheels) w.rotation.x = (s / WHEEL) % (Math.PI * 2);
      team.wheels[0].visible = broken === 0;

      team.root.updateMatrixWorld(true);
      place.compose(team.root.position, quat.setFromAxisAngle(UP, p.yaw), ONE);
      const go = Math.min(1, Math.max(0, p.speed - 0.3) / 10);
      for (let h = 0; h < 4; h++) {
        matrix.makeTranslation((h - 1.5) * ABREAST, 0, AHEAD);
        matrix.premultiply(place);
        // Strides by the ground covered, each horse a little apart.
        made.horses.pose(i * 4 + h, matrix, s / 6.2 + h * 0.13 + i * 0.3, go);
      }

      const d = team.driver;
      blend(d, "legs", { idle: 1 }, dt, 0);
      blend(d, "arms", { idle: 1 }, dt, 0);
      d.mixer.update(dt);
      // Thrown clear of a wreck, he stands beside it.
      const off = Math.min(1, Math.max(0, broken - 0.6) / 1.2);
      d.model.position.set(-1.7 * off, FLOOR * (1 - off) + 0.03, -0.1 - off);
      const lean = 0.16 * go * (1 - off);
      d.model.rotation.set(lean, off * Math.PI * 0.8, 0);
      d.model.updateMatrixWorld(true);
      const hold = 1 - off;
      aim(d, "upperarm_l", "lowerarm_l", [0.22, -0.75, 0.6], hold);
      aim(d, "lowerarm_l", "hand_l", [-0.35, 0.05, 1], hold);
      aim(d, "upperarm_r", "lowerarm_r", [-0.22, -0.75, 0.6], hold);
      aim(d, "lowerarm_r", "hand_r", [0.35, 0.05, 1], hold);
      // The winner's arm goes up; and a man from a wreck waves that he's well.
      const won =
        race.order[0] === i ? Math.min(1, Math.max(0, t - race.home[i])) : 0;
      const up = Math.max(
        won,
        broken > 3 && broken < 9 ? 0.85 + 0.15 * Math.sin(t * 9) : 0,
      );
      aim(d, "upperarm_r", "lowerarm_r", [-0.3, 1, 0.1], up);
      aim(d, "lowerarm_r", "hand_r", [0, 1, 0.1], up);

      // Dust hangs where the wheels have been.
      const newest = Math.floor(t / PUFF_EVERY);
      for (let k = 0; k < PUFFS; k++) {
        const born = (newest - k) * PUFF_EVERY;
        const age = t - born;
        const life = age / (PUFFS * PUFF_EVERY);
        const n = newest - k;
        const q =
          born <= OFF
            ? null
            : ours
              ? (made.trail.of.find((d) => d.n === n) ?? null)
              : teamAt(race, i, born);
        const grow =
          q && q.speed > 3
            ? (0.25 + 1.5 * life) * Math.min(1, 4 * (1 - life))
            : 0;
        spot.set(
          (q?.x ?? 0) + Math.sin(n * 12.9) * 0.9,
          TRACK_Y + 0.15 + life * 1.1,
          (q?.z ?? 0) + Math.sin(n * 78.2) * 0.9,
        );
        made.dust.setMatrixAt(
          i * PUFFS + k,
          matrix.compose(
            spot,
            quat.identity(),
            size.set(grow, grow * 0.7, grow),
          ),
        );
      }
    }
    made.horses.done();
    made.dust.instanceMatrix.needsUpdate = true;

    const f = raceFocus(race, t);
    const [x, z] = circusToWorld(f.x, f.z);
    FIGHT.x = x;
    FIGHT.y = CIRCUS_AT.y + TRACK_Y;
    FIGHT.z = z;
  });

  return (
    <group
      position={[CIRCUS_AT.x, CIRCUS_AT.y, CIRCUS_AT.z]}
      rotation-y={-CIRCUS_AT.rot}
    >
      <primitive object={made.root} />
      <TrackBoards />
      <Stands venue="circus" seats={circusSeats} />
    </group>
  );
}
