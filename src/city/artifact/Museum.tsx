"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Group, Mesh, MeshBasicMaterial, type Texture } from "three";
import { PLAYER } from "../walk/player";
import {
  adMark,
  type Board,
  canvasTexture,
  FRAME,
  hangAds,
  markOn,
  PLANE,
  placeholder,
} from "./boards";
import {
  AD_SIZES,
  AD_SLOTS,
  COLUMN,
  EXHIBITS,
  FLOOR,
  HALL_Z,
  museumGround,
  PLINTH,
  PORTICO,
  toWorld,
  toYaw,
  WALL,
} from "./plan";

/** Drawn when within this many metres of the museum. */
const SHOW = 220;
/** Where a placement hangs: its centre in the city, and its facing. */
function hang(
  o: Group | Mesh,
  lx: number,
  y: number,
  lz: number,
  nx: number,
  nz: number,
  out: number,
) {
  const at = toWorld(lx + nx * out, lz + nz * out);
  o.position.set(at.x, museumGround() + FLOOR + y, at.z);
  o.rotation.y = toYaw(nx, nz);
}

/**
 * The museum's furnishings drawn over its stone: the ad placements (booked
 * creatives from ads.json, or placeholders), a placard on each exhibit, and
 * the name over the door. Only near the museum.
 */
export default function Museum() {
  const made = useMemo(() => {
    const root = new Group();
    root.name = "artifact-furnishings";
    const textures: Texture[] = [];
    const boards = new Map<string, Board>();
    const mark = adMark();
    textures.push(mark);

    for (const s of AD_SLOTS) {
      const size = AD_SIZES[s.size];
      const frame = new Mesh(PLANE, FRAME);
      frame.scale.set(size.w + 0.5, size.h + 0.5, 1);
      hang(frame, s.x, s.y, s.z, s.nx, s.nz, 0.04);
      // Unlit, like a lit screen: readable in the hall's shade.
      const mat = new MeshBasicMaterial({ toneMapped: false });
      const picture = new Mesh(PLANE, mat);
      picture.scale.set(size.w, size.h, 1);
      hang(picture, s.x, s.y, s.z, s.nx, s.nz, 0.07);
      boards.set(s.id, {
        mat,
        mark: markOn(picture, size.w, size.h, mark),
        blanks: [() => placeholder(s.id, s.size)],
      });
      root.add(frame, picture);
    }

    // A placard on the face of each plinth, towards the door.
    for (const e of EXHIBITS) {
      const tex = canvasTexture(512, 192, (g) => {
        g.fillStyle = "#3b3128";
        g.fillRect(0, 0, 512, 192);
        g.textAlign = "center";
        g.fillStyle = "#efe6d3";
        g.font = "600 46px Georgia, serif";
        g.fillText(e.name.toUpperCase(), 256, 86, 480);
        g.fillStyle = "#d9a35a";
        g.font = "34px Georgia, serif";
        g.fillText("Step up to go there", 256, 146);
      });
      textures.push(tex);
      const placard = new Mesh(PLANE, new MeshBasicMaterial({ map: tex }));
      placard.scale.set(1.3, 0.49, 1);
      hang(placard, e.x, PLINTH * 0.55, e.z, 0, 1, 0.77);
      root.add(placard);
    }

    // The name, cut in the entablature over the portico.
    const name = canvasTexture(1024, 128, (g) => {
      g.textAlign = "center";
      g.fillStyle = "#6e5e4a";
      g.font = "600 96px Georgia, serif";
      g.fillText("A R T I F A C T", 512, 100);
    });
    textures.push(name);
    const sign = new Mesh(
      PLANE,
      new MeshBasicMaterial({ map: name, transparent: true }),
    );
    sign.scale.set(16, 2, 1);
    hang(sign, 0, COLUMN + 0.95, HALL_Z + WALL + PORTICO + 0.2, 0, 1, 0.02);
    root.add(sign);

    return { root, textures, boards };
  }, []);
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
    const at = toWorld(0, 0);
    made.root.visible = Math.hypot(PLAYER.x - at.x, PLAYER.z - at.z) < SHOW;
    if (made.root.visible) ads.current?.tick(dt);
  });

  return <primitive object={made.root} />;
}
