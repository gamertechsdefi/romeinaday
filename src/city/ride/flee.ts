/** Someone put off their horse or cart, running from the player. */

import type { Walk } from "../walk/physics";
import { PLAYER } from "../walk/player";

const WAYS = [0, 0.5, -0.5, 1, -1, 1.7, -1.7];

export function flee(
  p: { x: number; y: number; z: number; yaw: number; speed: number },
  walk: Walk,
  dt: number,
) {
  const dx = p.x - PLAYER.x;
  const dz = p.z - PLAYER.z;
  const d = Math.hypot(dx, dz);
  const away = d > 0.1 ? Math.atan2(dx, dz) : p.yaw;
  let to: number | null = null;
  for (const w of WAYS) {
    const a = away + w;
    const s = Math.sin(a);
    const c = Math.cos(a);
    if (walk.clearance(p.x, p.y + 0.9, p.z, s, 0, c, 1.6) < 1.5) continue;
    const y = walk.floor(p.x + s, p.y, p.z + c, 1, 1.2);
    if (y === null || y < 0.3) continue;
    to = a;
    break;
  }
  const pace = to === null ? 0 : d < 30 ? 3.6 : 1.4;
  p.speed += (pace - p.speed) * Math.min(1, dt * 5);
  if (to === null) return;
  p.yaw +=
    Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)) *
    Math.min(1, dt * 8);
  p.x += Math.sin(to) * p.speed * dt;
  p.z += Math.cos(to) * p.speed * dt;
  const y = walk.floor(p.x, p.y, p.z, 1, 1.5) ?? p.y;
  p.y += (y - p.y) * Math.min(1, dt * 10);
}
