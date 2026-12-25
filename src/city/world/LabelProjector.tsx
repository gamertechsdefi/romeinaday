"use client";

import { useFrame } from "@react-three/fiber";
import { type RefObject, useMemo } from "react";
import { Vector3 } from "three";
import { PLACES } from "../data/places";
import { PLAYER } from "../walk/player";
import { groundAt } from "./heightfield";

type Props = {
  layerRef: RefObject<HTMLDivElement | null>;
};

/** Labels fade out beyond this distance from the camera. */
const FAR = 9000;
/**
 * And closer than this, where a hill's name floating over its summit would
 * sit on top of whatever monument is being looked at.
 */
const NEAR = 1100;
const NEAR_FADE = 400;
/** Clear space kept around each label, in pixels. */
const GAP = 6;

type Anchor = {
  key: string;
  rank: number;
  world: Vector3;
  el: HTMLElement | null;
  w: number;
  h: number;
  shown: boolean;
  // This frame:
  x: number;
  y: number;
  distance: number;
  fade: number;
  visible: boolean;
};

type Rect = { l: number; t: number; r: number; b: number };

/**
 * Projects each place onto the screen and moves its DOM label there. Where
 * labels would collide, the more important place keeps its label (the seven
 * hills first), then the one already showing, so labels don't flicker while
 * the camera turns, then the nearer one.
 */
export default function LabelProjector({ layerRef }: Props) {
  const anchors = useMemo<Anchor[]>(
    () =>
      PLACES.map((p) => ({
        key: p.key,
        rank: p.rank,
        world: new Vector3(p.x, groundAt(p.x, p.z) + p.lift, p.z),
        el: null,
        w: 0,
        h: 0,
        shown: false,
        x: 0,
        y: 0,
        distance: 0,
        fade: 0,
        visible: false,
      })),
    [],
  );
  const scratch = useMemo(() => new Vector3(), []);
  const placed = useMemo<Rect[]>(() => [], []);

  useFrame(({ camera, size }) => {
    const layer = layerRef.current;
    if (!layer) return;

    // Read every label's size before moving any: no forced layouts.
    for (const a of anchors) {
      a.el ??= layer.querySelector<HTMLElement>(`[data-place="${a.key}"]`);
      if (!a.el) continue;
      a.w = a.el.offsetWidth;
      a.h = a.el.offsetHeight;

      const v = scratch.copy(a.world).project(camera);
      a.distance = camera.position.distanceTo(a.world);
      // From the balloon, which flies far lower than the sky view, sooner.
      const near = PLAYER.aloft ? 220 : NEAR;
      a.fade = Math.min(1, Math.max(0, (a.distance - near) / NEAR_FADE));
      a.visible =
        v.z < 1 &&
        Math.abs(v.x) < 1.1 &&
        Math.abs(v.y) < 1.1 &&
        a.distance < FAR &&
        a.fade > 0;
      a.x = (v.x * 0.5 + 0.5) * size.width;
      a.y = (-v.y * 0.5 + 0.5) * size.height;
    }

    const order = anchors
      .filter((a) => a.el)
      .sort(
        (p, q) =>
          p.rank - q.rank ||
          Number(q.shown) - Number(p.shown) ||
          p.distance - q.distance,
      );

    placed.length = 0;
    for (const a of order) {
      const el = a.el as HTMLElement;
      if (a.visible) {
        const rect = {
          l: a.x - a.w / 2 - GAP,
          r: a.x + a.w / 2 + GAP,
          t: a.y - a.h / 2 - GAP,
          b: a.y + a.h / 2 + GAP,
        };
        const clash = placed.some(
          (o) => rect.l < o.r && rect.r > o.l && rect.t < o.b && rect.b > o.t,
        );
        a.shown = !clash;
        if (a.shown) placed.push(rect);
        // Keep moving a hidden label too, so it fades out where it was.
        el.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -50%)`;
      } else a.shown = false;
      el.style.opacity = a.shown ? String(a.fade) : "0";
    }
  });

  return null;
}
