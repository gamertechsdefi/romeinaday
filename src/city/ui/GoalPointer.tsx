"use client";

import { useEffect, useRef } from "react";
import { PLAYER } from "../walk/player";
import { currentGoal } from "./goal";
import { distanceText } from "./mapData";

/** What the arrow says by itself, or the map does. */
const BARE = /^(Find|Head for) (The |Temple of )?| \(.*\)$/g;

/**
 * The goal and an arrow to it, turned with the camera, updated every frame
 * without re-rendering.
 */
export default function GoalPointer({
  className = "",
  slim = false,
}: {
  className?: string;
  /** On a phone: one line, the place and how far. */
  slim?: boolean;
}) {
  const arrow = useRef<SVGSVGElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const dist = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const goal = currentGoal();
      if (box.current) box.current.style.display = goal ? "" : "none";
      if (!goal) return;
      const said =
        slim && goal.kind !== "life" ? goal.text.replace(BARE, "") : goal.text;
      if (text.current && text.current.textContent !== said)
        text.current.textContent = said;
      const a = arrow.current;
      const d = dist.current;
      if (!a || !d) return;
      a.dataset.kind = goal.kind;
      if (!goal.place) {
        a.style.visibility = "hidden";
        d.textContent = "";
        return;
      }
      const dx = goal.place.x - PLAYER.x;
      const dz = goal.place.z - PLAYER.z;
      const metres = Math.hypot(dx, dz);
      // The camera's heading on the ground, and the goal's, as screen angles.
      const fx = PLAYER.look[0] - PLAYER.eye[0];
      const fz = PLAYER.look[2] - PLAYER.eye[2];
      const angle = Math.atan2(dx, dz) - Math.atan2(fx, fz);
      a.style.visibility = metres < 3 ? "hidden" : "visible";
      a.style.transform = `rotate(${-angle}rad)`;
      d.textContent = metres < 3 ? "here" : distanceText(metres);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [slim]);
  return (
    <div
      ref={box}
      className={`flex items-center ${slim ? "gap-1" : "gap-2"} ${className}`}
    >
      <svg
        ref={arrow}
        viewBox="0 0 20 20"
        className={`shrink-0 text-[var(--terracotta)] transition-transform duration-75 ${slim ? "size-4 !text-[#f0c55a]" : "size-5 data-[kind=sight]:text-[#a07a1c] data-[kind=waypoint]:text-[#3f6b8a]"}`}
        aria-hidden="true"
      >
        <path d="M10 2 L16 16 L10 12.5 L4 16 Z" fill="currentColor" />
      </svg>
      <span
        ref={text}
        className={
          slim
            ? "line-clamp-2 min-w-0 flex-1 text-[0.68rem] leading-tight"
            : "flex-1 text-xs leading-snug"
        }
      />
      <span
        ref={dist}
        className={`shrink-0 text-[0.65rem] tabular-nums ${slim ? "opacity-80" : "text-[var(--ink-soft)]"}`}
      />
    </div>
  );
}
