"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  type BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";
import { groundAt } from "../world/heightfield";
import { adMark, type Board, hangAds } from "./boards";
import { HOARDINGS, type HoardingSlot, PICTURE } from "./hoardings";
import { type Sight, WIDE_POSTERS } from "./posters";

/** The boards are drawn from this near, metres. */
const SHOW = 220;
/** Pictures are fetched this near, and let go again this far. */
const NEAR = 120;
const FAR = 260;
/** Made solid once this near, when there is ground to stand on. */
const SOLID = 70;

/** The sight each place would only be telling people they are at. */
const HERE: Partial<Record<HoardingSlot, Sight>> = {
  "colosseum-gate": "colosseum",
  "circus-gate": "circus",
  baths: "baths",
  swim: "swim",
  pantheon: "pantheon",
  gladiators: "ludus",
  balloon: "balloon",
  markets: "markets",
};

const { w: W, h: H, y: Y, deep: DEEP } = PICTURE;
const TOP = Y + H;

const merged = (parts: BufferGeometry[]) => {
  const all = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return all;
};
const box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) => new BoxGeometry(w, h, d).translate(x, y + h / 2, z);

function build() {
  const wood = new MeshStandardMaterial({ color: "#6f4e31", roughness: 0.95 });
  const tile = new MeshStandardMaterial({ color: "#a9583a", roughness: 0.95 });
  // Two posts, let into the ground; a rail between them, low enough that
  // nobody expects to walk under; the boards; and a tiled ridge on top.
  const timber = merged([
    ...[-1, 1].map((s) =>
      box(s * (W / 2 + 0.12), -1.2, 0, 0.26, TOP + 1.5, 0.26),
    ),
    box(0, 0.45, 0, W, 0.16, 0.12),
    box(0, Y - 0.1, 0, W, H + 0.2, DEEP - 0.1),
  ]);
  const ridge = merged(
    [-1, 1].map((s) =>
      new BoxGeometry(W + 1, 0.08, 0.5)
        .rotateX(s * 0.5)
        .translate(0, TOP + 0.34, s * 0.2),
    ),
  );
  const picture = new PlaneGeometry(W, H).translate(0, Y + H / 2, DEEP / 2);
  const corner = new PlaneGeometry(0.5, 0.25).translate(
    W / 2 - 0.35,
    TOP - 0.22,
    DEEP / 2 + 0.02,
  );
  const tex = adMark();
  const label = new MeshBasicMaterial({ map: tex });

  const root = new Group();
  root.name = "hoardings";
  const slots = new Map<
    HoardingSlot,
    { board: Board; hung: ReturnType<typeof hangAds> | null; nearest: number }
  >();
  /** The posters, painted once for all the boards. */
  const painted = new Map<() => Texture, Texture>();
  const stands = HOARDINGS.map((at) => {
    let slot = slots.get(at.slot);
    if (!slot) {
      const all = (Object.keys(WIDE_POSTERS) as Sight[])
        .filter((s) => s !== HERE[at.slot])
        .map((s) => WIDE_POSTERS[s]);
      // Each begins with another, or a whole street would show the same.
      const first = (slots.size * 3) % all.length;
      const blanks = [...all.slice(first), ...all.slice(0, first)];
      slot = {
        // Unlit, like the others: readable whichever way the sun stands.
        board: {
          mat: new MeshBasicMaterial({ toneMapped: false }),
          mark: { visible: false },
          blanks,
        },
        hung: null,
        nearest: 0,
      };
      slots.set(at.slot, slot);
    }
    const posts = new Mesh(timber, wood);
    const roof = new Mesh(ridge, tile);
    for (const o of [posts, roof]) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
    const mark = new Mesh(corner, label);
    const obj = new Group().add(
      posts,
      roof,
      new Mesh(picture, slot.board.mat),
      mark,
    );
    obj.position.set(at.x, groundAt(at.x, at.z), at.z);
    obj.rotation.y = at.yaw;
    obj.visible = false;
    root.add(obj);
    return { at, slot, obj, mark, off: null as (() => void) | null };
  });
  const dispose = () => {
    for (const s of slots.values()) {
      s.hung?.dispose();
      s.hung = null;
      s.board.mat.dispose();
    }
    for (const t of painted.values()) t.dispose();
    painted.clear();
    for (const g of [timber, ridge, picture, corner]) g.dispose();
    for (const m of [wood, tile, label, tex]) m.dispose();
  };
  return { root, slots, stands, painted, dispose };
}

/** The boards about the city: see hoardings.ts for where. */
export default function StreetBoards({ walk }: { walk: Walk }) {
  const made = useMemo(build, []);
  useEffect(() => made.dispose, [made]);
  // Left standing, a board's own block would be taken for the ground under it
  // the next time.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new walk has none of the old one's blocks
  useEffect(
    () => () => {
      for (const s of made.stands) {
        s.off?.();
        s.off = null;
      }
    },
    [made, walk],
  );

  useFrame((_, dt) => {
    for (const s of made.slots.values()) s.nearest = Number.POSITIVE_INFINITY;
    for (const s of made.stands) {
      const { at, obj, slot } = s;
      const d = Math.hypot(at.x - PLAYER.x, at.z - PLAYER.z);
      slot.nearest = Math.min(slot.nearest, d);
      obj.visible = d < SHOW;
      s.mark.visible = slot.board.mark.visible;
      if (d > SOLID || s.off) continue;
      const floor = walk.floor(at.x, groundAt(at.x, at.z) + 1, at.z, 1, 4);
      if (floor === null) continue;
      obj.position.y = floor;
      s.off = walk.block(
        { x: at.x, y: floor - 0.5, z: at.z, yaw: at.yaw },
        { w: W + 0.5, h: TOP + 0.9, d: 0.3 },
      );
    }
    for (const [id, s] of made.slots) {
      if (!s.hung && s.nearest < SHOW) {
        s.board.mark.visible = false;
        s.hung = hangAds(new Map([[id, s.board]]), made.painted);
      } else if (s.hung && s.nearest > FAR) {
        s.hung.dispose();
        s.hung = null;
      }
      if (s.nearest < NEAR) s.hung?.tick(dt);
    }
  });

  return <primitive object={made.root} />;
}
