"use client";

import { useEffect, useRef, useState } from "react";
import { RING } from "../arena/ring";
import { PAD } from "../balloon/place";
import { BATHS } from "../baths/plan";
import { outsideCircus } from "../circus/place";
import { GUARDS } from "../crime/chase";
import { isThief } from "../crime/state";
import { LANDMARKS } from "../data/landmarks";
import { lifePlaces, marketStop, placeById } from "../life/places";
import { getLife } from "../life/store";
import {
  farDots,
  placeOf,
  remote,
  type Sample,
  useSeen,
} from "../net/presence";
import { HORSE } from "../ride/horse";
import { rails, tiedAt } from "../ride/tied";
import { city, getCity, useCity } from "../state/store";
import { START } from "../swim/place";
import { MARKET_IDS } from "../trade/wares";
import { useTouch } from "../walk/input";
import { PLAYER } from "../walk/player";
import GoalPointer from "./GoalPointer";
import { AskXeus } from "./Guide";
import { currentGoal, type Goal } from "./goal";
import { drawCity, landmarkSpot, whereAt } from "./mapData";
import { card } from "./styles";

/** Size of the dial, CSS pixels: on a desk, and on a phone. */
const SIZE = 176;
const PHONE_SIZE = 96;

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

/** How many sights have been found, on the rim of the dial. */
function Found() {
  const found = useCity((s) => s.discovered.length);
  return (
    <span
      role="img"
      aria-label={`${found} of ${LANDMARKS.length} sights found`}
      className="pointer-events-none absolute -bottom-1 right-0 rounded-full border border-[#c8961e] bg-[rgba(38,28,20,0.9)] px-1.5 text-[0.65rem] font-semibold tabular-nums text-[#f0c55a]"
    >
      {found}/{LANDMARKS.length}
    </span>
  );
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

/** A little house for the player's home, or a room they rent. */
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

/** A horseshoe: a stable, or (`own`) the player's horse where it waits. */
export function drawHorse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  own = false,
) {
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = own ? "#7a4526" : "#f6eedb";
  ctx.fill();
  ctx.strokeStyle = own ? "#f6eedb" : "#7a4526";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y - 0.4, 3.1, Math.PI * 0.72, Math.PI * 2.28);
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Each sign as strokes, in a 24-unit square: an armourer's crossed blades,
 * the watch's bars, waves for the race, and so on. */
const SIGNS = {
  shop: [
    "#4a4038",
    "M5 5L18.5 18.5M14 18.5L18.5 14M19 5L5.5 18.5M10 18.5L5.5 14",
  ],
  watch: ["#8e2f25", "M7 5V19M12 5V19M17 5V19"],
  swim: ["#2f6470", "M4 9Q8 5 12 9T20 9M4 16Q8 12 12 16T20 16"],
  chariot: ["#8a6712", "M9 15a4 4 0 1 0 0.01 0M5 6V12H14L20 9M9 15V23M5 19H13"],
  ring: ["#8e2f25", "M12 4V16M8 13H16M12 16V20M5 7Q4 14 8 18M19 7Q20 14 16 18"],
  baths: [
    "#2f6470",
    "M5 13H19Q19 19 12 19T5 13M8 10Q6.5 8 8 6T8 3M12 10Q10.5 8 12 6T12 3M16 10Q14.5 8 16 6T16 3",
  ],
  dice: ["#5a3d28", "M6 6H18V18H6ZM9.5 9.5V9.6M14.5 14.5V14.6M12 12V12.1"],
  boats: ["#2f5470", "M4 13H20L17 18H7ZM12 13V4L18 11H12"],
  fishing: [
    "#2f6470",
    "M4 12Q10 5 16 12Q10 19 4 12M16 12L20.5 8V16ZM8 11V11.1",
  ],
  market: [
    "#5f7442",
    "M3 10L6 4H18L21 10ZM3 10Q6 14 9 10Q12 14 15 10Q18 14 21 10M6 13V20M18 13V20M6 17H18",
  ],
  church: ["#8a6712", "M12 3V21M6.5 9H17.5"],
  mosque: ["#2c7a86", "M15.5 5A8 8 0 1 0 19 15A7 7 0 1 1 15.5 5"],
  balloon: [
    "#96302a",
    "M12 3a6 6 0 0 1 6 6q0 3-4 6H10q-4-3-4-6a6 6 0 0 1 6-6M10 18h4v3h-4Z",
  ],
} as const;
export type Sign = keyof typeof SIGNS;
const drawn = new Map<Sign, Path2D>();

/** The same sign, for the map's key. */
export function SignIcon({ kind }: { kind: Sign }) {
  const [ink, d] = SIGNS[kind];
  return (
    <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" aria-hidden="true">
      <path
        d={d}
        fill="none"
        stroke={ink}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function drawSign(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: Sign,
) {
  const [ink, d] = SIGNS[kind];
  let path = drawn.get(kind);
  if (!path) {
    path = new Path2D(d);
    drawn.set(kind, path);
  }
  ctx.beginPath();
  ctx.arc(x, y, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = "#f6eedb";
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.save();
  ctx.translate(x - 5.4, y - 5.4);
  ctx.scale(0.45, 0.45);
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(path);
  ctx.restore();
}

type Marked = { x: number; z: number; kind: Sign; name: string };
let marked: Marked[];
/** Where the signs hang, by the kind of place. */
const HANGS: Partial<Record<string, [Sign, string]>> = {
  shop: ["shop", "Armourer"],
  watch: ["watch", "Watch"],
  tavern: ["dice", "Tavern"],
  boats: ["boats", "Boats"],
  fishing: ["fishing", "Fishing"],
  fishmonger: ["fishing", "Fishmonger"],
  church: ["church", "Church"],
  mosque: ["mosque", "Mosque"],
};
export function signs() {
  marked ??= [
    { x: PAD.x, z: PAD.z, kind: "balloon", name: "Balloon" },
    { ...START, kind: "swim", name: "Swimming race" },
    { ...outsideCircus(), kind: "chariot", name: "Chariot race" },
    {
      x: RING.school.x,
      z: RING.school.z,
      kind: "ring",
      name: "Gladiators' school",
    },
    ...BATHS.map(
      (b): Marked => ({ x: b.x, z: b.z, kind: "baths", name: b.name }),
    ),
    // One for each market, not for every stall in it.
    ...MARKET_IDS.flatMap((id): Marked[] => {
      const p = marketStop(id);
      return p ? [{ x: p.x, z: p.z, kind: "market", name: "Market" }] : [];
    }),
    ...lifePlaces().flatMap((p): Marked[] => {
      const sign = HANGS[p.kind];
      return sign ? [{ x: p.x, z: p.z, kind: sign[0], name: sign[1] }] : [];
    }),
  ];
  return marked;
}

let yards: ReturnType<typeof lifePlaces> | null = null;
export function stables() {
  yards ??= lifePlaces().filter((p) => p.kind === "stable");
  return yards;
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
      // Their own house, and a room they rent.
      for (const id of ["home", living ? life?.room?.id : null]) {
        const home = id ? placeById(id) : null;
        if (home) {
          const [hx, hy] = project(home.x, home.z);
          const [cx, cy] = clamp(hx, hy, 9);
          drawHome(ctx, cx, cy);
        }
      }

      for (const p of stables()) {
        const [sx, sy] = project(p.x, p.z);
        if (Math.hypot(sx - R, sy - R) < R - 9) drawHorse(ctx, sx, sy);
      }
      for (const p of rails()) {
        const [sx, sy] = project(p.x, p.z);
        if (Math.hypot(sx - R, sy - R) < R - 9 && tiedAt(p.id) > 0)
          drawHorse(ctx, sx, sy);
      }
      for (const p of signs()) {
        const [sx, sy] = project(p.x, p.z);
        if (Math.hypot(sx - R, sy - R) < R - 9) drawSign(ctx, sx, sy, p.kind);
      }
      if (HORSE.has && !HORSE.riding) {
        const [hx, hy] = clamp(...project(HORSE.x, HORSE.z), 9);
        drawHorse(ctx, hx, hy, true);
      }

      // Those farther off, where they were in the last half minute.
      ctx.fillStyle = "rgba(63, 107, 138, 0.55)";
      for (const p of farDots()) {
        const [sx, sy] = project(p.x, p.z);
        if (Math.hypot(sx - R, sy - R) > R - 4) continue;
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const id of seenRef.current) {
        const r = remote(id);
        const p = r && placeOf(r, sample);
        if (!p) continue;
        const [sx, sy] = project(p.x, p.z);
        if (Math.hypot(sx - R, sy - R) > R - 4) continue;
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = isThief(id) ? "#d9622f" : "#3f6b8a";
        ctx.fill();
        ctx.strokeStyle = "#f6eedb";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      // The watch: red, and ringed when they have the player in sight.
      for (const g of GUARDS) {
        if (!g.on) continue;
        const [sx, sy] = clamp(...project(g.x, g.z), 6);
        ctx.beginPath();
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fillStyle = "#a3271b";
        ctx.fill();
        ctx.strokeStyle = g.sees ? "#ffd9a0" : "#2b2118";
        ctx.lineWidth = 1.4;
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

  const touch = useTouch();
  if (!shown) return null;
  const zoomBtn =
    "flex size-6 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--parchment)] text-sm leading-none text-[var(--ink)] shadow-sm hover:border-[var(--terracotta)] hover:text-[var(--terracotta)] disabled:opacity-40";
  return (
    <div className="pointer-events-none absolute right-3 top-3 flex flex-col items-center gap-1.5 sm:right-6 sm:top-6 short:right-3 short:top-3 touch:right-3 touch:top-3 touch:items-end">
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
        <AskXeus className="absolute -bottom-2 -right-1.5 touch:-left-4 touch:right-auto" />
        {touch && <Found />}
        <div className="pointer-events-auto absolute -bottom-1 -left-1 flex flex-col gap-1 max-sm:hidden short:hidden touch:hidden">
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
      {/* By touch the way to go is part of the map. */}
      {touch && (
        <div className="mt-1.5 w-[9.5rem] rounded-2xl bg-[rgba(38,28,20,0.72)] px-2 py-0.5 text-[var(--card)]">
          <GoalPointer slim />
        </div>
      )}
      <div
        className={`${card} touch:hidden max-w-[11rem] rounded-full px-3 py-0.5 text-center text-[0.68rem] text-[var(--ink)] max-sm:hidden short:hidden`}
      >
        <span ref={where} className="block truncate" />
      </div>
    </div>
  );
}
