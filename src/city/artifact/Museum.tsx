"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from "three";
import { PLAYER } from "../walk/player";
import { loadAds } from "./ads";
import {
  AD_SIZES,
  AD_SLOTS,
  type AdSlot,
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
const PLANE = new PlaneGeometry(1, 1);
const FRAME = new MeshStandardMaterial({ color: "#3b3128", roughness: 0.6 });

function canvasTexture(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (g) draw(g);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearFilter;
  t.anisotropy = 4;
  return t;
}

/** An unbooked placement: its size, for whoever would book it. */
function placeholder(slot: AdSlot) {
  const size = AD_SIZES[slot.size];
  const scale = 512 / Math.max(size.px[0], size.px[1]);
  const w = Math.round(size.px[0] * scale);
  const h = Math.round(size.px[1] * scale);
  return canvasTexture(w, h, (g) => {
    g.fillStyle = "#efe6d3";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#b5532c";
    g.lineWidth = 6;
    g.setLineDash([18, 12]);
    g.strokeRect(14, 14, w - 28, h - 28);
    g.setLineDash([]);
    g.textAlign = "center";
    g.fillStyle = "#b5532c";
    const big = Math.round(Math.min(w, h) * 0.16);
    g.font = `600 ${big}px Georgia, serif`;
    g.fillText(size.label, w / 2, h / 2 - big * 0.2);
    g.fillStyle = "#4a3b2c";
    g.font = `${Math.round(big * 0.34)}px Georgia, serif`;
    g.fillText("ADVERTISE HERE", w / 2, h / 2 + big * 0.55);
    g.fillStyle = "#7a6852";
    g.font = `${Math.round(big * 0.26)}px Georgia, serif`;
    g.fillText(`${size.px[0]} × ${size.px[1]} px`, w / 2, h / 2 + big * 1.05);
    g.fillText(slot.id, w / 2, h - 34);
  });
}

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
    const boards = new Map<string, MeshBasicMaterial>();

    for (const s of AD_SLOTS) {
      const size = AD_SIZES[s.size];
      const frame = new Mesh(PLANE, FRAME);
      frame.scale.set(size.w + 0.5, size.h + 0.5, 1);
      hang(frame, s.x, s.y, s.z, s.nx, s.nz, 0.04);
      const tex = placeholder(s);
      textures.push(tex);
      // Unlit, like a lit screen: readable in the hall's shade.
      const mat = new MeshBasicMaterial({ map: tex, toneMapped: false });
      const picture = new Mesh(PLANE, mat);
      picture.scale.set(size.w, size.h, 1);
      hang(picture, s.x, s.y, s.z, s.nx, s.nz, 0.07);
      boards.set(s.id, mat);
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

  // Booked creatives replace the placeholders as their images load.
  useEffect(() => {
    let cancelled = false;
    const loader = new TextureLoader();
    loadAds().then((book) => {
      for (const [id, c] of Object.entries(book.slots)) {
        const mat = made.boards.get(id);
        if (!mat) continue;
        loader.load(c.image, (tex) => {
          if (cancelled) return tex.dispose();
          tex.colorSpace = SRGBColorSpace;
          tex.anisotropy = 4;
          made.textures.push(tex);
          mat.map = tex;
          mat.needsUpdate = true;
        });
      }
    });
    return () => {
      cancelled = true;
      for (const t of made.textures) t.dispose();
      made.root.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && m.material !== FRAME)
          (m.material as MeshBasicMaterial).dispose();
      });
    };
  }, [made]);

  useFrame(() => {
    const at = toWorld(0, 0);
    made.root.visible = Math.hypot(PLAYER.x - at.x, PLAYER.z - at.z) < SHOW;
  });

  return <primitive object={made.root} />;
}
