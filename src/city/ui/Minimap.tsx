"use client";

import { useEffect, useRef, useState } from "react";
import { LANDMARKS } from "../data/landmarks";
import { placeById } from "../life/places";
import { getLife } from "../life/store";
import { placeOf, remote, type Sample, useSeen } from "../net/presence";
import { city, getCity, useCity } from "../state/store";
import { PLAYER } from "../walk/player";
import { currentGoal, type Goal } from "./goal";
import { drawCity, landmarkSpot, whereAt } from "./mapData";
import { card } from "./styles";

/** Size of the dial, CSS pixels: on a desk, and on a phone. */
const SIZE = 176;
const PHONE_SIZE = 112;

/** Whether the screen is phone-sized (narrow, or short), kept up to date. */
function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 639px), (max-height: 500px)");
    const on = () => setPhone(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return phone;
}
/** How many metres from the centre to the rim, at each zoom. */
const ZOOMS = [140, 280, 560] as const;

export const GOAL_COLOUR: Record<Goal["kind"], string> = {
  life: "#b5532c",
  sight: "#c8961e",
  waypoint: "#3f6b8a",
};

/** A pin: a monument, found (filled) or not yet (a ring with a question). */
export function drawSight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  found: boolean,
  r = 5,
) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = found ? "#b5532c" : "rgba(246,238,219,0.95)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = found ? "#5a2814" : "#a07a1c";
  ctx.stroke();
  ctx.fillStyle = found ? "#f6eedb" : "#a07a1c";
  ctx.font = `700 ${Math.round(r * 1.5)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(found ? "✓" : "?", x, y + 0.5);
}

/** A diamond for the goal. */
export function drawGoal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colour: string,
  r = 6,
) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#f6eedb";
  ctx.stroke();
}

/** A little house for the player's room. */
export function drawHome(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - 6);
  ctx.lineTo(x + 6, y);
  ctx.lineTo(x + 4, y);
  ctx.lineTo(x + 4, y + 5);
  ctx.lineTo(x - 4, y + 5);
  ctx.lineTo(x - 4, y);
  ctx.lineTo(x - 6, y);
  ctx.closePath();
  ctx.fillStyle = "#4a5a3c";
  ctx.fill();
  ctx.strokeStyle = "#f6eedb";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

/** The player: an arrowhead pointing the way they face. */
export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  r = 8,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(-r * 0.7, r * 0.65);
  ctx.lineTo(-r * 0.35, 0);
  ctx.lineTo(-r * 0.7, -r * 0.65);
  ctx.closePath();
  ctx.fillStyle = "#2b2118";
  ctx.fill();
  ctx.strokeStyle = "#f6eedb";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/**
 * On foot: a round map that turns with the camera, the player at its middle,
 * the monuments (found and not yet), the room, the goal (on the rim when it
 * is further off) and the other players. Click it, or M, for the whole city.
 */
export default function Minimap() {
  const walking = useCity((s) => s.walking);
  const landing = useCity((s) => s.landing);
  const mapOpen = useCity((s) => s.mapOpen);
  const canvas = useRef<HTMLCanvasElement>(null);
  const where = useRef<HTMLSpanElement>(null);
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const seen = useSeen();
  const seenRef = useRef(seen);
  seenRef.current = seen;

  const shown = walking && !landing && !mapOpen;
  const size = usePhone() ? PHONE_SIZE : SIZE;

  useEffect(() => {
    if (!shown) return;
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = size * dpr;
    el.height = size * dpr;
    const sample: Sample = {
      t: 0,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      speed: 0,
      flags: 0,
    };
    let raf = 0;
    let named = 0;
    const R = size / 2;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const fx = PLAYER.look[0] - PLAYER.eye[0];
      const fz = PLAYER.look[2] - PLAYER.eye[2];
      const theta =
        fx === 0 && fz === 0 ? 0 : -Math.PI / 2 - Math.atan2(fz, fx);
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      const scale = (R - 4) / ZOOMS[zoomRef.current];
      const project = (x: number, z: number) => {
        const dx = x - PLAYER.x;
        const dz = z - PLAYER.z;
        return [
          R + (dx * cos - dz * sin) * scale,
          R + (dx * sin + dz * cos) * scale,
        ] as const;
      };
      /** On the dial, or pinned to its rim. */
      const clamp = (sx: number, sy: number, inset: number) => {
        const dx = sx - R;
        const dy = sy - R;
        const d = Math.hypot(dx, dy);
        const max = R - inset;
        return d <= max
          ? ([sx, sy, false] as const)
          : ([R + (dx / d) * max, R + (dy / d) * max, true] as const);
      };

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      ctx.arc(R, R, R, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#dccfae";
      ctx.fillRect(0, 0, size, size);
      // The city, turned and scaled about the player.
      ctx.save();
      ctx.translate(R, R);
      ctx.rotate(theta);
      ctx.scale(scale, scale);
      ctx.translate(-PLAYER.x, -PLAYER.z);
      ctx.imageSmoothingEnabled = true;
      drawCity(ctx);
      ctx.restore();

      const { discovered } = getCity();
      for (const l of LANDMARKS) {
        const at = landmarkSpot(l.id);
        if (!at) continue;
        const [sx, sy] = project(at.x, at.z);
        if (Math.hypot(sx - R, sy - R) > R - 6) continue;
        drawSight(ctx, sx, sy, discovered.includes(l.id));
      }

      const { life, living } = getLife();
      if (living && life?.room) {
        const home = placeById(life.room.id);
        if (home) {
          const [hx, hy] = project(home.x, home.z);
          const [cx, cy] = clamp(hx, hy, 9);
          drawHome(ctx, cx, cy);
        }
      }

      for (const id of seenRef.current) {
        const r = remote(id);
        const p = r && placeOf(r, sample);
        if (!p) continue;
        const [sx, sy] = project(p.x, p.z);
        if (Math.hypot(sx - R, sy - R) > R - 4) continue;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = "#3f6b8a";
        ctx.fill();
        ctx.strokeStyle = "#f6eedb";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      const goal = currentGoal();
      if (goal?.place) {
        const [gx, gy] = project(goal.place.x, goal.place.z);
        const [cx, cy, rim] = clamp(gx, gy, 8);
        // On the rim, it pulses so the eye finds it.
        const pulse = rim ? 1 + 0.18 * Math.sin(now / 220) : 1;
        drawGoal(ctx, cx, cy, GOAL_COLOUR[goal.kind], 6 * pulse);
      }

      // The player, facing the way they walk.
      const [px, py] = [Math.sin(PLAYER.yaw), Math.cos(PLAYER.yaw)];
      drawPlayer(
        ctx,
        R,
        R,
        Math.atan2(px * sin + py * cos, px * cos - py * sin),
      );
      ctx.restore();

      // North on the rim.
      const nx = R + sin * (R - 10);
      const ny = R - cos * (R - 10);
      ctx.beginPath();
      ctx.arc(nx, ny, 8, 0, Math.PI * 2);
      ctx.fillStyle = "#f6eedb";
      ctx.fill();
      ctx.strokeStyle = "#b5532c";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#b5532c";
      ctx.font = "700 10px var(--display), serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("N", nx, ny + 0.5);

      if (now - named > 500 && where.current) {
        named = now;
        const name = whereAt(PLAYER.x, PLAYER.z);
        if (where.current.textContent !== name)
          where.current.textContent = name;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [shown, size]);

  if (!shown) return null;
  const zoomBtn =
    "flex size-6 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--parchment)] text-sm leading-none text-[var(--ink)] shadow-sm hover:border-[var(--terracotta)] hover:text-[var(--terracotta)] disabled:opacity-40";
  return (
    <div className="pointer-events-none absolute right-3 top-3 flex flex-col items-center gap-1.5 sm:right-6 sm:top-6 short:right-3 short:top-3">
      <div className="relative">
        <button
          type="button"
          onClick={() => city.openMap(true)}
          title="Open the map (M)"
          aria-label="Open the map of Rome"
          className="pointer-events-auto block rounded-full border-[3px] border-[#8a6d48] shadow-[0_3px_14px_rgba(43,33,24,0.35),inset_0_0_0_1px_rgba(246,238,219,0.6)]"
        >
          <canvas
            ref={canvas}
            className="block rounded-full"
            style={{ width: size, height: size }}
          />
        </button>
        <div className="pointer-events-auto absolute -bottom-1 -left-1 flex flex-col gap-1 max-sm:hidden short:hidden">
          <button
            type="button"
            className={zoomBtn}
            aria-label="Zoom in"
            disabled={zoom === 0}
            onClick={() => setZoom((z) => Math.max(0, z - 1))}
          >
            +
          </button>
          <button
            type="button"
            className={zoomBtn}
            aria-label="Zoom out"
            disabled={zoom === ZOOMS.length - 1}
            onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))}
          >
            −
          </button>
        </div>
      </div>
      <div
        className={`${card} max-w-[11rem] rounded-full px-3 py-0.5 text-center text-[0.68rem] text-[var(--ink)] max-sm:hidden short:hidden`}
      >
        <span ref={where} className="block truncate" />
      </div>
    </div>
  );
}
