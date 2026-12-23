"use client";

import { useEffect, useState } from "react";
import { LANDMARK_BY_ID, LANDMARKS } from "../data/landmarks";
import { city, useCity } from "../state/store";
import { PLAYER } from "../walk/player";
import { landmarkNear } from "./mapData";
import { card } from "./styles";

/** How long the banner stays up. */
const SHOWN_MS = 8000;

/**
 * The guided tour, as play: walking up to a monument finds it. A banner
 * says so, with its story a key away (I), and the map keeps the count.
 */
export default function Discovery() {
  const walking = useCity((s) => s.walking);
  const ready = useCity((s) => s.walkReady);
  const landing = useCity((s) => s.landing);
  const count = useCity((s) => s.discovered.length);
  const mapOpen = useCity((s) => s.mapOpen);
  const [found, setFound] = useState<string | null>(null);

  useEffect(() => city.loadDiscovered(), []);

  // Every few frames: is the player by a monument not yet found?
  useEffect(() => {
    if (!walking || !ready || landing) return;
    const t = window.setInterval(() => {
      const near = landmarkNear(PLAYER.x, PLAYER.z);
      if (near && city.discover(near)) setFound(near);
    }, 300);
    return () => window.clearInterval(t);
  }, [walking, ready, landing]);

  useEffect(() => {
    if (!found) return;
    const t = window.setTimeout(() => setFound(null), SHOWN_MS);
    const key = (e: KeyboardEvent) => {
      if (e.code !== "KeyI" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable]")) return;
      city.select(found);
      setFound(null);
    };
    window.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", key);
    };
  }, [found]);

  const l = found ? LANDMARK_BY_ID.get(found) : null;
  if (!l || !walking || mapOpen) return null;
  const all = count === LANDMARKS.length;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[38%] flex justify-center px-4 short:left-[20.5rem] short:right-[8.5rem] short:top-3 short:px-0">
      <div
        aria-live="polite"
        className={`${card} pointer-events-auto animate-[discover_0.6s_ease-out] rounded-lg border-[#c8961e]/70 px-6 py-3 text-center shadow-[0_4px_30px_rgba(200,150,30,0.35)]`}
      >
        <p className="font-[family-name:var(--display)] text-[0.65rem] tracking-[0.3em] text-[#a07a1c]">
          {all ? "EVERY SIGHT OF ROME FOUND" : "SIGHT FOUND"}
        </p>
        <p className="mt-0.5 font-[family-name:var(--display)] text-2xl tracking-[0.08em] text-[var(--ink)]">
          {l.english}
        </p>
        <p className="text-xs italic text-[var(--ink-soft)]">
          {l.latin} · {count} of {LANDMARKS.length}
        </p>
        <button
          type="button"
          onClick={() => {
            city.select(l.id);
            setFound(null);
          }}
          className="mt-2 rounded bg-[var(--terracotta)] px-3 py-1 touch:py-2.5 font-[family-name:var(--display)] text-[0.68rem] tracking-[0.14em] text-[var(--parchment)] hover:opacity-90"
        >
          READ ITS STORY <span className="opacity-70 touch:hidden">(I)</span>
        </button>
      </div>
    </div>
  );
}
