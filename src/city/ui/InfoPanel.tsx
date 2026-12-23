"use client";

import { useEffect } from "react";
import { goTo } from "../artifact/interact";
import { LANDMARK_BY_ID, LANDMARKS } from "../data/landmarks";
import { useLife } from "../life/store";
import { city, getCity, useCity } from "../state/store";
import { card, chip } from "./styles";

/** How long the tour lingers at each stop when playing by itself. */
const AUTOPLAY_MS = 14000;

/** The tour plays itself, one stop at a time, while autoplay is on. */
function useAutoplay() {
  const autoplay = useCity((s) => s.autoplay && s.tour !== null);
  const selected = useCity((s) => s.selected);
  useEffect(() => {
    if (!autoplay || !selected) return;
    const t = window.setTimeout(() => city.step(1), AUTOPLAY_MS);
    return () => window.clearTimeout(t);
  }, [autoplay, selected]);
}

/** Esc closes; the arrow keys walk the tour (or the list). */
function useKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, [contenteditable]")) return;
      const { selected, walking } = getCity();
      if (e.key === "Escape" && selected) city.close();
      // On foot the arrow keys walk.
      else if (walking) return;
      else if (e.key === "ArrowRight" && selected) city.step(1);
      else if (e.key === "ArrowLeft" && selected) city.step(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/** The selected monument's history, and the tour's controls. */
export default function InfoPanel() {
  useAutoplay();
  useKeys();
  const selected = useCity((s) => s.selected);
  const tour = useCity((s) => s.tour);
  const autoplay = useCity((s) => s.autoplay);
  const walking = useCity((s) => s.walking);
  const waypoint = useCity((s) => s.waypoint);
  const living = useLife((s) => s.living);
  const landmark = selected ? LANDMARK_BY_ID.get(selected) : undefined;
  if (!landmark) return null;

  return (
    <aside
      aria-label={landmark.english}
      aria-live="polite"
      className={`${card} pointer-events-auto absolute inset-x-2 bottom-2 flex max-h-[48vh] flex-col rounded-lg sm:inset-x-auto sm:bottom-auto sm:right-6 sm:w-[23rem] short:bottom-3 short:right-3 short:top-3 short:z-10 short:max-h-none ${
        // On foot the minimap holds the top right corner.
        walking
          ? "sm:top-[16rem] sm:max-h-[calc(100dvh-22rem)]"
          : "sm:top-28 sm:max-h-[calc(100dvh-13rem)]"
      }`}
    >
      <div className="flex items-start gap-3 px-5 pt-4">
        <div className="min-w-0 flex-1">
          <p className="font-[family-name:var(--display)] text-[0.68rem] tracking-[0.2em] text-[var(--terracotta)] uppercase">
            {landmark.latin}
          </p>
          <h2 className="mt-1 text-2xl leading-tight text-[var(--ink)]">
            {landmark.english}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => city.close()}
          aria-label="Close"
          title="Close (Esc)"
          className="-mr-2 -mt-1 rounded px-2 py-1 text-xl leading-none text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
        >
          ×
        </button>
      </div>

      <dl className="mx-5 mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 border-y border-[var(--line)]/60 py-2 text-xs">
        <dt className="text-[var(--ink-soft)]">Built</dt>
        <dd className="text-[var(--ink)]">{landmark.built}</dd>
        <dt className="text-[var(--ink-soft)]">By</dt>
        <dd className="text-[var(--ink)]">{landmark.builder}</dd>
      </dl>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-3 text-sm leading-relaxed text-[var(--ink)]">
        {landmark.story.map((p) => (
          <p key={p.slice(0, 24)}>{p}</p>
        ))}
      </div>

      <div className="flex items-center gap-2 border-t border-[var(--line)]/60 px-4 py-2.5">
        {walking ? (
          <>
            <button
              type="button"
              className={`${chip} ${waypoint === landmark.id ? "border-[#3f6b8a] text-[#3f6b8a]" : ""}`}
              onClick={() =>
                city.setWaypoint(waypoint === landmark.id ? null : landmark.id)
              }
            >
              {waypoint === landmark.id ? "Clear the mark" : "Mark the way"}
            </button>
            <button
              type="button"
              className={chip}
              title={
                living
                  ? "Walk there: it takes the time, and tires you"
                  : undefined
              }
              onClick={() => {
                city.close();
                goTo(`landmark:${landmark.id}`);
              }}
            >
              {living ? "Walk there" : "Go there"}
            </button>
            <button
              type="button"
              className={`${chip} ml-auto`}
              onClick={() => city.close()}
            >
              Close
            </button>
          </>
        ) : tour !== null ? (
          <>
            <button
              type="button"
              className={chip}
              onClick={() => city.step(-1)}
              aria-label="Previous stop"
              title="Previous (←)"
            >
              ‹
            </button>
            <span className="min-w-12 text-center text-xs tabular-nums text-[var(--ink-soft)]">
              {tour + 1} / {LANDMARKS.length}
            </span>
            <button
              type="button"
              className={chip}
              onClick={() => city.step(1)}
              aria-label="Next stop"
              title="Next (→)"
            >
              ›
            </button>
            <button
              type="button"
              className={chip}
              onClick={() => city.setAutoplay(!autoplay)}
              aria-pressed={autoplay}
            >
              {autoplay ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              className={`${chip} ml-auto`}
              onClick={() => city.overview()}
            >
              End tour
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={chip}
              onClick={() => city.overview()}
            >
              Back to the overview
            </button>
            <span className="ml-auto text-[0.68rem] text-[var(--ink-soft)]">
              ← → for more
            </span>
          </>
        )}
      </div>
    </aside>
  );
}
