"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  type Texture,
} from "three";
import {
  adMark,
  type Board,
  canvasTexture,
  FRAME,
  hangAds,
  markOn,
  PLANE,
  placeholder,
} from "../artifact/boards";
import type { Character } from "../life/model";
import Citizen, { newPose, type Pose } from "../walk/Citizen";
import { PLAYER } from "../walk/player";
import {
  BANNER_Y,
  BANNER_Z,
  BANNERS,
  CHURCH,
  DOOR,
  type Faith,
  FRONT,
  HOME,
  MOSQUE,
  prayerYaw,
  STREET,
  toWorld,
  toYaw,
  VICUS,
  vicusGround,
} from "./plan";

/** Those at prayer are drawn from this near, metres. */
const PEOPLE = 70;

/** Put something at a place of the street's frame, looking along (nx, nz). */
function hang(
  o: Object3D,
  x: number,
  y: number,
  z: number,
  nx: number,
  nz: number,
) {
  const at = toWorld(x, z);
  o.position.set(at.x, vicusGround() + y, at.z);
  o.rotation.y = toYaw(nx, nz);
}

function build() {
  const root = new Group();
  root.name = "vicus-furnishings";
  const textures: Texture[] = [];
  const boards = new Map<string, Board>();
  const mark = adMark();
  textures.push(mark);
  for (const b of BANNERS) {
    const y = STREET + BANNER_Y + b.h / 2;
    const frame = new Mesh(PLANE, FRAME);
    frame.scale.set(b.w + 0.4, b.h + 0.4, 1);
    hang(frame, b.x, y, BANNER_Z + 0.1, 0, -1);
    // Unlit, like the museum's: readable whichever way the sun stands.
    const mat = new MeshBasicMaterial({ toneMapped: false });
    const picture = new Mesh(PLANE, mat);
    picture.scale.set(b.w, b.h, 1);
    hang(picture, b.x, y, BANNER_Z + 0.06, 0, -1);
    boards.set(b.id, {
      mat,
      mark: markOn(picture, b.w, b.h, mark),
      blanks: [() => placeholder(b.id, b.size)],
    });
    root.add(frame, picture);
  }

  // The names over the doors.
  const sign = (
    text: string,
    wide: number,
    x: number,
    y: number,
    z: number,
    nx: number,
    nz: number,
  ) => {
    const tex = canvasTexture(768, 128, (g) => {
      g.fillStyle = "#3b3128";
      g.fillRect(0, 0, 768, 128);
      g.strokeStyle = "#c9a04c";
      g.lineWidth = 5;
      g.strokeRect(8, 8, 752, 112);
      g.textAlign = "center";
      g.fillStyle = "#f0e2c4";
      g.font = "600 62px Georgia, serif";
      g.fillText(text, 384, 86, 700);
    });
    textures.push(tex);
    const o = new Mesh(PLANE, new MeshBasicMaterial({ map: tex }));
    o.scale.set(wide, wide / 6, 1);
    hang(o, x, y, z, nx, nz);
    root.add(o);
  };
  sign("YOUR HOME", 3, HOME.x, HOME.floor + DOOR.h + 0.68, FRONT + 0.29, 0, 1);
  sign(
    "THE CHURCH",
    3.6,
    CHURCH.x + CHURCH.hx + 4.17,
    CHURCH.floor + 4.11,
    CHURCH.z,
    1,
    0,
  );
  sign(
    "THE MOSQUE",
    3,
    MOSQUE.x - MOSQUE.hx - MOSQUE.court - 0.82,
    4.15,
    MOSQUE.z,
    -1,
    0,
  );
  return { root, textures, boards };
}

/* ------------------------------------------------------ those who pray */

type Devout = { x: number; z: number; at: Faith; who: Character; cloth: Color };
const devout = (
  at: Faith,
  x: number,
  z: number,
  i: number,
  sex: Character["sex"],
  cloth: string,
): Devout => ({
  at,
  x,
  z,
  cloth: new Color(cloth),
  who: {
    name: "At prayer",
    sex,
    skin: [1, 3, 2, 4, 0][i % 5],
    face: (i * 2 + 1) % 5,
    hair:
      sex === "female"
        ? "Hair_Knot"
        : ["Hair_Shaggy", "Hair_Curls", "Hair_Receding", "Hair_Forward"][i % 4],
    hairColor: ["#2b1d14", "#7a7168", "#1d1512", "#4a2f1c"][i % 4],
    origin: "",
  },
});
/** The church's kneel between the benches, the mosque's stand in a row. */
const DEVOUT: Devout[] = [
  devout("church", CHURCH.x - 4.25, CHURCH.z - 1.7, 0, "male", "#d9c9a8"),
  devout("church", CHURCH.x - 1.75, CHURCH.z + 2.1, 1, "female", "#8d5a4c"),
  devout("church", CHURCH.x + 0.75, CHURCH.z - 2.3, 2, "male", "#6f7c84"),
  devout("mosque", MOSQUE.x + 4.6, MOSQUE.z - 1.5, 3, "male", "#f1ece0"),
  devout("mosque", MOSQUE.x + 4.6, MOSQUE.z + 0.1, 1, "male", "#cfd6d2"),
  devout("mosque", MOSQUE.x + 4.6, MOSQUE.z + 1.7, 0, "male", "#7d8a6b"),
];

function Congregation() {
  const poses = useRef<Pose[]>(DEVOUT.map(() => newPose()));
  useFrame(({ clock }) => {
    DEVOUT.forEach((d, i) => {
      // In the church each keeps their own time; in the mosque, together.
      const t = clock.elapsedTime + 2;
      poses.current[i].pray = { faith: d.at, t };
    });
  });
  return (
    <>
      {DEVOUT.map((d, i) => {
        const at = toWorld(d.x, d.z);
        const floor = d.at === "church" ? CHURCH.floor : MOSQUE.floor + 0.02;
        return (
          <group
            key={`${d.at}${d.x}:${d.z}`}
            position={[at.x, vicusGround() + floor, at.z]}
            rotation-y={prayerYaw(d.at)}
          >
            <Citizen
              pose={poses.current[i]}
              character={d.who}
              cloth={d.cloth}
            />
          </group>
        );
      })}
    </>
  );
}

/** New Street's banners, its signs, and those at prayer. */
export default function Street() {
  const made = useMemo(build, []);
  const [people, setPeople] = useState(false);
  const ads = useRef<ReturnType<typeof hangAds> | null>(null);

  useEffect(() => {
    const hung = hangAds(made.boards);
    ads.current = hung;
    return () => {
      ads.current = null;
      hung.dispose();
      for (const t of made.textures) t.dispose();
      made.root.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && m.material !== FRAME)
          (m.material as MeshBasicMaterial).dispose();
      });
    };
  }, [made]);

  useFrame((_, dt) => {
    ads.current?.tick(dt);
    const far = Math.hypot(PLAYER.x - VICUS.x, PLAYER.z - VICUS.z);
    const on = far < (people ? PEOPLE + 15 : PEOPLE) && PLAYER.y < 60;
    if (on !== people) setPeople(on);
  });

  return (
    <primitive object={made.root}>
      {people && (
        <Suspense fallback={null}>
          <Congregation />
        </Suspense>
      )}
    </primitive>
  );
}
