"use client";

import { Line } from "@react-three/drei";
import { useMemo } from "react";
import { Vector3 } from "three";
import { useCity } from "../state/store";
import { groundAt } from "../world/heightfield";
import { outlineOf } from "./outline";

const GOLD = "#f0c14b";
const STEP = 10;
const LIFT = 2;

/** An outline's lines, draped over the terrain. */
function useDraped(id: string) {
  return useMemo(() => {
    const outline = outlineOf(id);
    if (!outline) return [];
    return outline.lines.map(({ points, closed }) => {
      const out: Vector3[] = [];
      const ring = closed ? [...points, points[0]] : points;
      for (let i = 1; i < ring.length; i++) {
        const [x0, z0] = ring[i - 1];
        const [x1, z1] = ring[i];
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / STEP));
        for (let k = i === 1 ? 0 : 1; k <= n; k++) {
          const x = x0 + ((x1 - x0) * k) / n;
          const z = z0 + ((z1 - z0) * k) / n;
          out.push(new Vector3(x, groundAt(x, z) + LIFT, z));
        }
      }
      return out;
    });
  }, [id]);
}

function Outline({ id, strong }: { id: string; strong: boolean }) {
  const lines = useDraped(id);
  return lines.map((points, i) => (
    <Line
      // biome-ignore lint/suspicious/noArrayIndexKey: an outline's lines never reorder
      key={i}
      points={points}
      color={GOLD}
      lineWidth={strong ? 3 : 2}
      transparent
      opacity={strong ? 0.95 : 0.6}
      depthTest={false}
      renderOrder={10}
    />
  ));
}

/** Outlines the hovered and the selected landmark on the ground. */
export default function Highlight() {
  const hovered = useCity((s) => s.hovered);
  const selected = useCity((s) => s.selected);
  // On foot, outlines drawn through walls would only confuse.
  const walking = useCity((s) => s.walking);
  if (walking) return null;
  return (
    <>
      {selected && <Outline key={`s-${selected}`} id={selected} strong />}
      {hovered && hovered !== selected && (
        <Outline key={`h-${hovered}`} id={hovered} strong={false} />
      )}
    </>
  );
}
