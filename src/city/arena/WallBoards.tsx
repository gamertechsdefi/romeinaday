"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
} from "three";
import { adMark, type Board, FRAME, hangAds } from "../artifact/boards";
import { POSTERS } from "../artifact/posters";
import { ellipsePoint } from "../landmarks/colosseumPlan";
import { PLAYER } from "../walk/player";
import { fromArena } from "./place";
import { COLUMNS, PANEL, PANEL_Y, PANELS, WALL_SLOT } from "./wall";

/** Pictures are fetched and changed only from this near, metres. */
const NEAR = 160;

type Piece = { u0: number; u1: number; y0: number; y1: number };
/**
 * The same piece of every panel as one shape: u and y in metres from the
 * panel's lower left corner, `out` in front of the wall.
 */
function strip(p: Piece, out: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const cols = p.u1 - p.u0 > 3 ? COLUMNS : 2;
  for (const panel of PANELS) {
    const first = pos.length / 3;
    for (let c = 0; c < cols; c++) {
      const s = c / (cols - 1);
      const at = ((p.u0 + (p.u1 - p.u0) * s) / PANEL.w) * (COLUMNS - 1);
      // Past the panel's ends, straight on.
      const i = Math.min(COLUMNS - 2, Math.max(0, Math.floor(at)));
      const t = panel[i] + (panel[i + 1] - panel[i]) * (at - i);
      const [x, z] = ellipsePoint(t, -out);
      pos.push(x, PANEL_Y + p.y0, z, x, PANEL_Y + p.y1, z);
      uv.push(s, 0, s, 1);
      if (c === 0) continue;
      const k = first + c * 2;
      index.push(k - 2, k, k + 1, k - 2, k + 1, k - 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const BLANKS = [POSTERS.circus, POSTERS.baths, POSTERS.swim, POSTERS.balloon];

/** The boards round the sand, inside the Colosseum's own group. */
export default function WallBoards() {
  const made = useMemo(() => {
    const root = new Group();
    root.name = "arena-boards";
    const { w, h, out } = PANEL;
    const mat = new MeshBasicMaterial({ toneMapped: false });
    const tex = adMark();
    const mark = new Mesh(
      strip({ u0: w - 1.6, u1: w - 0.2, y0: h - 0.9, y1: h - 0.2 }, out + 0.03),
      new MeshBasicMaterial({ map: tex }),
    );
    mark.visible = false;
    root.add(
      new Mesh(
        strip({ u0: -0.15, u1: w + 0.15, y0: -0.15, y1: h + 0.15 }, out - 0.05),
        FRAME,
      ),
      new Mesh(strip({ u0: 0, u1: w, y0: 0, y1: h }, out), mat),
      mark,
    );
    const boards = new Map<string, Board>([
      [WALL_SLOT.id, { mat, mark, blanks: BLANKS }],
    ]);
    return { root, boards, tex };
  }, []);
  const ads = useRef<ReturnType<typeof hangAds> | null>(null);

  useEffect(() => {
    const hung = hangAds(made.boards);
    ads.current = hung;
    return () => {
      ads.current = null;
      hung.dispose();
      made.tex.dispose();
      for (const o of made.root.children as Mesh[]) {
        o.geometry.dispose();
        if (o.material !== FRAME) (o.material as MeshBasicMaterial).dispose();
      }
    };
  }, [made]);

  useFrame((_, dt) => {
    if (fromArena(PLAYER.x, PLAYER.z) < NEAR) ads.current?.tick(dt);
  });

  return <primitive object={made.root} />;
}
