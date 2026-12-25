/** Solid boxes for the props of a place, given in the prop's own frame. */
import type { Object3D } from "three";
import type { Walk } from "./physics";

/** Across, along and up from its foot: middle, then size. */
export type PropBox = readonly [
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
];

/** Makes a prop solid where it stands. Returns how to undo it. */
export function blockProp(
  walk: Walk,
  obj: Object3D,
  boxes: readonly PropBox[],
) {
  const yaw = obj.rotation.y;
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const { x: ox, y, z: oz } = obj.position;
  const off = boxes.map(([x, z, w, d, h]) =>
    walk.block(
      { x: ox + x * c + z * s, y, z: oz - x * s + z * c, yaw },
      {
        w,
        h,
        d,
      },
    ),
  );
  return () => {
    for (const f of off) f();
  };
}
