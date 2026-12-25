/**
 * Where the ground lies close to a house: one coarse picture of the whole
 * city from above, brightest under the walls and fading a few metres out. The
 * ground is darkened by it, as light is shut out at the foot of a wall, and
 * paved by it, since the streets run between the houses.
 */
import { DataTexture, LinearFilter, RedFormat } from "three";

/** It covers this far from the Forum each way, in metres. */
export const CONTACT_HALF = 3072;
const PX = 2048;
/** Metres from a wall to where it is no longer felt. */
const REACH = 9;
const M = (CONTACT_HALF * 2) / PX;

const data = new Uint8Array(PX * PX);
const texture = new DataTexture(data, PX, PX, RedFormat);
texture.magFilter = LinearFilter;
texture.minFilter = LinearFilter;
texture.needsUpdate = true;

export const CONTACT = { value: texture };

export function paintContact(
  boxes: readonly { x: number; z: number; w: number; d: number; rot: number }[],
) {
  data.fill(0);
  for (const b of boxes) {
    const r = Math.hypot(b.w, b.d) / 2 + REACH;
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    const px = (v: number) => Math.floor((v + CONTACT_HALF) / M);
    const i1 = Math.min(PX - 1, px(b.x + r));
    const j1 = Math.min(PX - 1, px(b.z + r));
    for (let j = Math.max(0, px(b.z - r)); j <= j1; j++) {
      const dz = (j + 0.5) * M - CONTACT_HALF - b.z;
      for (let i = Math.max(0, px(b.x - r)); i <= i1; i++) {
        const dx = (i + 0.5) * M - CONTACT_HALF - b.x;
        const u = Math.max(0, Math.abs(dx * c + dz * s) - b.w / 2);
        const v = Math.max(0, Math.abs(dz * c - dx * s) - b.d / 2);
        const near = 255 * (1 - Math.sqrt(u * u + v * v) / REACH);
        const k = j * PX + i;
        if (near > data[k]) data[k] = near;
      }
    }
  }
  texture.needsUpdate = true;
}
