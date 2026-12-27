"use client";

import { useEffect, useRef, useState } from "react";
import { goTo } from "../artifact/interact";
import { LANDMARK_BY_ID, LANDMARKS } from "../data/landmarks";
import { GOODS } from "../economy/data";
import { loafPrice } from "../life/model";
import { placeById } from "../life/places";
import { getLife, useLife } from "../life/store";
import {
  farDots,
  placeOf,
  remote,
  type Sample,
  useSeen,
} from "../net/presence";
import { HORSE } from "../ride/horse";
import { city, getCity, useCity } from "../state/store";
import { byTouch } from "../walk/input";
import { PLAYER } from "../walk/player";
import { currentGoal } from "./goal";
import {
  drawGoal,
  drawHome,
  drawHorse,
  drawPlayer,
  drawSight,
  drawSign,
  GOAL_COLOUR,
  type Sign,
  SignIcon,
  signs,
  stables,
} from "./Minimap";
import {
  BOUNDS,
  distanceText,
  drawCity,
  landmarkSpot,
  MAP_COLOURS,
} from "./mapData";
import { Trading } from "./StallPanel";
import { card, chip } from "./styles";

type Tab = "sights" | "market";

const ARROW = { 1: "▲", 0: "·", [-1]: "▼" } as const;

/** Pixels per metre, at the closest and furthest. */
const MIN_SCALE = 0.08;
const MAX_SCALE = 2.5;

/** The whole city, north up: drag to pan, scroll to zoom, click a monument. */
function MapCanvas({
  picked,
  onPick,
  focus,
}: {
  picked: string | null;
  onPick: (id: string | null) => void;
  /** Bumped with a place to centre on. */
  focus: { x: number; z: number; n: number } | null;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef({ x: PLAYER.x, z: PLAYER.z, scale: 0.35 });
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const seen = useSeen();
  const seenRef = useRef(seen);
  seenRef.current = seen;

  useEffect(() => {
    if (focus) {
      view.current.x = focus.x;
      view.current.z = focus.z;
      view.current.scale = Math.max(view.current.scale, 0.5);
    }
  }, [focus]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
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
    const v = view.current;
    const size = () => [el.clientWidth, el.clientHeight] as const;
    const toScreen = (x: number, z: number) => {
      const [w, h] = size();
      return [
        w / 2 + (x - v.x) * v.scale,
        h / 2 + (z - v.z) * v.scale,
      ] as const;
    };
    const toWorld = (sx: number, sy: number) => {
      const [w, h] = size();
      return [
        v.x + (sx - w / 2) / v.scale,
        v.z + (sy - h / 2) / v.scale,
      ] as const;
    };
    const keepInside = () => {
      v.x = Math.min(BOUNDS.x1, Math.max(BOUNDS.x0, v.x));
      v.z = Math.min(BOUNDS.z1, Math.max(BOUNDS.z0, v.z));
    };

    // Names already on the map this frame: one that would cover another is
    // left out until the map is closer.
    const taken: [number, number, number][] = [];
    const icons: [number, number][] = [];
    const widths = new Map<string, number>();
    const label = (
      text: string,
      x: number,
      y: number,
      colour: string,
      bold = false,
      // Nor over a neighbour's sign.
      shy = false,
    ) => {
      ctx.font = `${bold ? 700 : 600} 11px system-ui, sans-serif`;
      let half = widths.get(text);
      if (half === undefined) {
        half = ctx.measureText(text).width / 2 + 3;
        widths.set(text, half);
      }
      for (const [tx, ty, th] of taken)
        if (Math.abs(tx - x) < th + half && Math.abs(ty - y) < 13) return;
      if (shy)
        for (const [ix, iy] of icons)
          if (Math.abs(ix - x) < half + 7 && iy > y - 7 && iy < y + 19) return;
      taken.push([x, y, half]);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(246,238,219,0.9)";
      ctx.strokeText(text, x, y);
      ctx.fillStyle = colour;
      ctx.fillText(text, x, y);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const [w, h] = size();
      if (
        el.width !== Math.round(w * dpr) ||
        el.height !== Math.round(h * dpr)
      ) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = MAP_COLOURS.outside;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(v.scale, v.scale);
      ctx.translate(-v.x, -v.z);
      drawCity(ctx);
      ctx.restore();

      const { discovered } = getCity();
      const labels = v.scale > 0.12;
      taken.length = 0;
      // The picked one first, so that its name always has room.
      const order = [...LANDMARKS].sort(
        (a, b) =>
          Number(b.id === pickedRef.current) -
          Number(a.id === pickedRef.current),
      );
      for (const l of order) {
        const at = landmarkSpot(l.id);
        if (!at) continue;
        const [sx, sy] = toScreen(at.x, at.z);
        if (sx < -80 || sy < -20 || sx > w + 80 || sy > h + 20) continue;
        const found = discovered.includes(l.id);
        const chosen = pickedRef.current === l.id;
        if (chosen) {
          ctx.beginPath();
          ctx.arc(sx, sy, 13, 0, Math.PI * 2);
          ctx.strokeStyle = "#2b2118";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        drawSight(ctx, sx, sy, found, 7);
        if (labels || chosen) {
          label(
            l.english,
            sx,
            sy + 10,
            found ? MAP_COLOURS.ink : "#7a5c14",
            chosen,
          );
        }
      }

      const { life, living } = getLife();
      for (const id of ["home", living ? life?.room?.id : null]) {
        const home = id ? placeById(id) : null;
        if (home) {
          const [hx, hy] = toScreen(home.x, home.z);
          drawHome(ctx, hx, hy);
        }
      }

      const named = [
        ...stables().map((p) => ({
          x: p.x,
          z: p.z,
          kind: null,
          name: "Horses",
        })),
        ...signs(),
      ];
      icons.length = 0;
      for (const p of named) {
        const [sx, sy] = toScreen(p.x, p.z);
        if (p.kind) drawSign(ctx, sx, sy, p.kind);
        else drawHorse(ctx, sx, sy);
        icons.push([sx, sy]);
      }
      if (v.scale >= 0.3)
        for (const p of named) {
          const [sx, sy] = toScreen(p.x, p.z);
          label(p.name, sx, sy + 9, MAP_COLOURS.ink, false, true);
        }
      if (HORSE.has && !HORSE.riding)
        drawHorse(ctx, ...toScreen(HORSE.x, HORSE.z), true);

      // Those farther off, where they were in the last half minute.
      ctx.fillStyle = "rgba(63, 107, 138, 0.55)";
      for (const p of farDots()) {
        const [sx, sy] = toScreen(p.x, p.z);
        ctx.beginPath();
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const id of seenRef.current) {
        const r = remote(id);
        const p = r && placeOf(r, sample);
        if (!p) continue;
        const [sx, sy] = toScreen(p.x, p.z);
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#3f6b8a";
        ctx.fill();
        ctx.strokeStyle = "#f6eedb";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      const goal = currentGoal();
      if (goal?.place) {
        const [gx, gy] = toScreen(goal.place.x, goal.place.z);
        drawGoal(ctx, gx, gy, GOAL_COLOUR[goal.kind], 7 + Math.sin(now / 250));
      }

      const [px, py] = toScreen(PLAYER.x, PLAYER.z);
      // A ring that breathes round the player, so they are found at once.
      ctx.beginPath();
      ctx.arc(px, py, 14 + 4 * Math.sin(now / 300), 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(43,33,24,0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();
      drawPlayer(
        ctx,
        px,
        py,
        Math.atan2(Math.cos(PLAYER.yaw), Math.sin(PLAYER.yaw)),
        10,
      );
    };
    raf = requestAnimationFrame(frame);

    // Drag to pan; a click without a drag picks the nearest monument.
    // Two fingers pinch to zoom.
    let drag: { x: number; y: number; moved: number } | null = null;
    const fingers = new Map<number, [number, number]>();
    const down = (e: PointerEvent) => {
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag || !fingers.has(e.pointerId)) return;
      if (fingers.size > 1) {
        const before = pinch();
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        const after = pinch();
        zoomAt(after.x, after.y, after.spread / before.spread);
        // Not a tap, and no jump when one finger lifts.
        drag.moved = 100;
        return;
      }
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
      v.x -= dx / v.scale;
      v.z -= dy / v.scale;
      keepInside();
    };
    const cancel = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      const left = [...fingers.values()][0];
      drag = left ? { x: left[0], y: left[1], moved: 100 } : null;
    };
    const up = (e: PointerEvent) => {
      if (drag && drag.moved < 5) {
        const r = el.getBoundingClientRect();
        const sx = e.clientX - r.left;
        const sy = e.clientY - r.top;
        let best: string | null = null;
        let bestD = e.pointerType === "touch" ? 26 : 16;
        for (const l of LANDMARKS) {
          const at = landmarkSpot(l.id);
          if (!at) continue;
          const [lx, ly] = toScreen(at.x, at.z);
          const d = Math.hypot(lx - sx, ly - sy);
          if (d < bestD) {
            bestD = d;
            best = l.id;
          }
        }
        onPick(best);
      }
      cancel(e);
    };
    const pinch = () => {
      const [a, b] = [...fingers.values()];
      return {
        x: (a[0] + b[0]) / 2,
        y: (a[1] + b[1]) / 2,
        spread: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
      };
    };
    const zoomAt = (clientX: number, clientY: number, by: number) => {
      const r = el.getBoundingClientRect();
      const sx = clientX - r.left;
      const sy = clientY - r.top;
      const [wx, wz] = toWorld(sx, sy);
      v.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * by));
      // Keep the spot under the pointer where it was.
      const [w, h] = size();
      v.x = wx - (sx - w / 2) / v.scale;
      v.z = wz - (sy - h / 2) / v.scale;
      keepInside();
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("wheel", wheel);
    };
  }, [onPick]);

  const zoomBy = (k: number) => {
    const v = view.current;
    v.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * k));
  };
  const btn =
    "flex size-8 items-center justify-center rounded border border-[var(--line)] bg-[var(--parchment)] text-base text-[var(--ink)] shadow-sm hover:border-[var(--terracotta)] hover:text-[var(--terracotta)]";
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden rounded-md border border-[var(--line)]">
      <canvas
        ref={canvas}
        className="block size-full cursor-grab touch-none active:cursor-grabbing"
        aria-label="Map of Rome"
      />
      <div className="absolute right-2 top-2 flex flex-col gap-1">
        <button
          type="button"
          className={btn}
          onClick={() => zoomBy(1.4)}
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => zoomBy(1 / 1.4)}
          aria-label="Zoom out"
        >
          −
        </button>
        <button
          type="button"
          className={btn}
          title="Back to where you stand"
          aria-label="Centre on me"
          onClick={() => {
            view.current.x = PLAYER.x;
            view.current.z = PLAYER.z;
          }}
        >
          ◎
        </button>
      </div>
      <MapKey />
    </div>
  );
}

const KEY_SIGNS: [Sign, string][] = [
  ["market", "Market"],
  ["shop", "Armourer"],
  ["dice", "Tavern"],
  ["baths", "Baths"],
  ["ring", "Gladiators"],
  ["chariot", "Chariots"],
  ["swim", "Swimming"],
  ["boats", "Boats"],
  ["fishing", "Fishing"],
  ["balloon", "Balloon"],
  ["church", "Church"],
  ["mosque", "Mosque"],
  ["watch", "Watch"],
];
const KEY_MARKS = [
  ["●", "#b5532c", "Found"],
  ["?", "#a07a1c", "To find"],
  ["◆", "#b5532c", "Goal"],
  ["⌂", "#4a5a3c", "Home"],
  ["●", "#3f6b8a", "Players"],
  ["∩", "#7a4526", "Horses"],
] as const;

/** What the signs mean. Put away at first on a phone, where it would cover
 * the map. */
function MapKey() {
  const [open, setOpen] = useState(() => !byTouch() && window.innerWidth > 900);
  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-start gap-1">
      {open && (
        <ul
          className={`${card} pointer-events-auto grid grid-cols-3 gap-x-3 gap-y-0.5 rounded px-2.5 py-1.5 text-[0.65rem] text-[var(--ink-soft)] sm:grid-cols-6`}
        >
          {KEY_MARKS.map(([mark, ink, name]) => (
            <li key={name} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="w-3.5 text-center"
                style={{ color: ink }}
              >
                {mark}
              </span>
              {name}
            </li>
          ))}
          {KEY_SIGNS.map(([kind, name]) => (
            <li key={kind} className="flex items-center gap-1.5">
              <SignIcon kind={kind} />
              {name}
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        aria-expanded={open}
        className={`${chip} pointer-events-auto !bg-[var(--parchment)] shadow-sm`}
        onClick={() => setOpen(!open)}
      >
        {open ? "Hide key" : "Key"}
      </button>
    </div>
  );
}

/** One monument picked: its story, the mark, the way there. */
function Picked({ id, onClose }: { id: string; onClose: () => void }) {
  const l = LANDMARK_BY_ID.get(id);
  const found = useCity((s) => s.discovered.includes(id));
  const waypoint = useCity((s) => s.waypoint);
  const living = useLife((s) => s.living);
  const at = landmarkSpot(id);
  if (!l || !at) return null;
  const metres = Math.hypot(at.x - PLAYER.x, at.z - PLAYER.z);
  const marked = waypoint === id;
  return (
    <div className="rounded-md border border-[var(--line)] bg-[var(--parchment)]/70 p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-[family-name:var(--display)] text-[0.62rem] tracking-[0.18em] text-[var(--terracotta)] uppercase">
            {l.latin}
          </p>
          <h3 className="text-lg leading-tight text-[var(--ink)]">
            {l.english}
          </h3>
          <p className="mt-0.5 text-[0.68rem] text-[var(--ink-soft)]">
            {found ? "✓ Found" : "Not yet found"} · {distanceText(metres)} away
            · {l.built}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-lg leading-none text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
        >
          ×
        </button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          className={`${chip} ${marked ? "border-[#3f6b8a] text-[#3f6b8a]" : ""}`}
          onClick={() => city.setWaypoint(marked ? null : id)}
        >
          {marked ? "Clear the mark" : "Mark the way"}
        </button>
        <button
          type="button"
          className={chip}
          onClick={() => {
            city.openMap(false);
            city.select(id);
          }}
        >
          {found ? "Read its story" : "What is it?"}
        </button>
        <button
          type="button"
          className={`${chip} col-span-2`}
          title={living ? "Takes time, and tires you" : undefined}
          onClick={() => {
            city.openMap(false);
            goTo(`landmark:${id}`);
          }}
        >
          {living ? "Walk there" : "Go there"}
        </button>
      </div>
    </div>
  );
}

function Sights({ onPick }: { onPick: (id: string) => void }) {
  const discovered = useCity((s) => s.discovered);
  const n = LANDMARKS.length;
  const found = LANDMARKS.filter((l) => discovered.includes(l.id)).length;
  return (
    <>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-[var(--ink)]">
          <strong>{found}</strong> of {n} sights found
        </span>
        <span className="text-[0.65rem] text-[var(--ink-soft)]">
          Walk up to one to find it
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--line)]/40">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#c8961e] to-[#b5532c] transition-[width] duration-500"
          style={{ width: `${(100 * found) / n}%` }}
        />
      </div>
      <ol className="mt-2 divide-y divide-[var(--line)]/40">
        {LANDMARKS.map((l) => {
          const yes = discovered.includes(l.id);
          const at = landmarkSpot(l.id);
          const metres = at ? Math.hypot(at.x - PLAYER.x, at.z - PLAYER.z) : 0;
          return (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => onPick(l.id)}
                className="flex w-full items-center gap-2 py-1.5 text-left text-xs hover:text-[var(--terracotta)]"
              >
                <span
                  aria-hidden="true"
                  className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[0.6rem] font-bold ${
                    yes
                      ? "bg-[var(--terracotta)] text-[var(--parchment)]"
                      : "border border-[#a07a1c] text-[#a07a1c]"
                  }`}
                >
                  {yes ? "✓" : "?"}
                </span>
                <span
                  className={`flex-1 truncate ${yes ? "text-[var(--ink)]" : "text-[var(--ink-soft)]"}`}
                >
                  {l.english}
                </span>
                <span className="tabular-nums text-[0.65rem] text-[var(--ink-soft)]">
                  {distanceText(metres)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Today's prices, as the notice board on the Forum has them. */
function Market() {
  const e = useCity((s) => s.economy);
  const loaf = loafPrice(e.index.wheat);
  const t = e.today;
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded border border-[var(--line)] bg-[var(--parchment)]/70 p-2">
          <p className="text-[0.62rem] tracking-[0.12em] text-[var(--ink-soft)]">
            A LOAF TODAY
          </p>
          <p className="font-[family-name:var(--display)] text-xl text-[var(--ink)]">
            {loaf} d{" "}
            <span className="text-xs text-[var(--ink-soft)]">
              {ARROW[e.trend.wheat]}
            </span>
          </p>
        </div>
        <div className="rounded border border-[var(--line)] bg-[var(--parchment)]/70 p-2">
          <p className="text-[0.62rem] tracking-[0.12em] text-[var(--ink-soft)]">
            GRAIN IN STORE
          </p>
          <p className="font-[family-name:var(--display)] text-xl text-[var(--ink)]">
            {e.horrea >= e.target
              ? "Ample"
              : e.horrea >= e.target * 0.6
                ? "Thin"
                : "Short"}
          </p>
        </div>
      </div>
      <p className="mt-2 text-[0.68rem] italic text-[var(--ink-soft)]">
        {t.ships > 0
          ? `${t.ships} grain ships came in today.`
          : "No grain ships today."}
        {t.storm ? " Storms at sea." : ""}
        {t.festival ? ` ${t.festival}.` : ""}
        {t.games ? " Games in the arena." : ""}
      </p>
      <Trading />
      <table className="mt-2 w-full text-xs">
        <thead>
          <tr className="text-left text-[0.62rem] text-[var(--ink-soft)]">
            <th className="py-1 font-normal">Good</th>
            <th className="py-1 text-right font-normal">Today, denarii</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]/40">
          {GOODS.map((g) => {
            const dir = e.trend[g.id];
            return (
              <tr key={g.id}>
                <td className="py-1 text-[var(--ink)]">
                  {g.name}{" "}
                  <span className="text-[0.62rem] text-[var(--ink-soft)]">
                    / {g.unit}
                  </span>
                </td>
                <td className="py-1 text-right tabular-nums text-[var(--ink)]">
                  <span
                    className={`mr-1 text-[0.6rem] ${dir > 0 ? "text-[#8e2f25]" : dir < 0 ? "text-[#4f6a2f]" : "text-[var(--ink-soft)]"}`}
                  >
                    {ARROW[dir]}
                  </span>
                  {(g.edict * e.index[g.id]).toFixed(g.edict < 20 ? 1 : 0)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button
        type="button"
        className={`${chip} mt-3 w-full`}
        onClick={() => {
          city.openMap(false);
          city.openEconomy(true);
        }}
      >
        All prices and news
      </button>
    </>
  );
}

/** M: the whole city, the sights to find, and the day's market. */
export default function CityMap() {
  const open = useCity((s) => s.mapOpen);
  const walking = useCity((s) => s.walking);
  const [tab, setTab] = useState<Tab>("sights");
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState<{
    x: number;
    z: number;
    n: number;
  } | null>(null);

  // M and Esc are the walker's keys (walk/Walker.tsx).
  if (!open || !walking) return null;

  const pickFromList = (id: string) => {
    setPicked(id);
    const at = landmarkSpot(id);
    if (at) setFocus({ ...at, n: (focus?.n ?? 0) + 1 });
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[rgba(20,16,12,0.45)] p-2 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="map-title"
        className={`${card} flex h-full max-h-[52rem] w-full max-w-6xl flex-col gap-2 rounded-lg p-3 sm:p-4`}
      >
        <div className="flex items-baseline gap-3">
          <h2
            id="map-title"
            className="font-[family-name:var(--display)] text-lg tracking-[0.2em] text-[var(--ink)]"
          >
            ROME
          </h2>
          <span className="text-xs italic text-[var(--ink-soft)]">AD 320</span>
          <span className="ml-auto hidden text-[0.65rem] text-[var(--ink-soft)] sm:inline touch:hidden">
            Drag to move · Scroll to zoom · M or Esc to close
          </span>
          <button
            type="button"
            className={`${chip} max-sm:ml-auto touch:ml-auto`}
            onClick={() => city.openMap(false)}
          >
            Close
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row">
          <MapCanvas picked={picked} onPick={setPicked} focus={focus} />
          <aside className="flex max-h-[45%] min-h-0 flex-col gap-2 sm:max-h-none sm:w-80">
            {picked && <Picked id={picked} onClose={() => setPicked(null)} />}
            <div role="tablist" className="flex gap-1 text-xs">
              {(
                [
                  ["sights", "Sights"],
                  ["market", "Market"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`flex-1 rounded px-2.5 py-1 font-[family-name:var(--display)] tracking-[0.12em] transition-colors ${
                    tab === id
                      ? "bg-[var(--terracotta)] text-[var(--parchment)]"
                      : "border border-[var(--line)] text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
                  }`}
                >
                  {label.toUpperCase()}
                </button>
              ))}
            </div>
            <div
              role="tabpanel"
              className="min-h-0 flex-1 overflow-y-auto pr-1"
            >
              {tab === "sights" ? <Sights onPick={pickFromList} /> : <Market />}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
