"use client";

import { useEffect } from "react";
import { LANDMARKS } from "../data/landmarks";
import { readHash, writeHash } from "../lib/hash";
import { useLife } from "../life/store";
import { city, useCity } from "../state/store";
import GoalPointer from "./GoalPointer";
import Hints, { KeyHelp } from "./Hints";
import { card, chip } from "./styles";

/** Without a life: the sights still to find, and the way to the next. */
function Quest() {
  const found = useCity((s) => s.discovered.length);
  const n = LANDMARKS.length;
  return (
    <section
      aria-label="Sights of Rome"
      className={`${card} pointer-events-auto absolute left-3 right-[8.75rem] top-3 rounded-lg sm:right-auto sm:w-64 px-3.5 py-3 text-sm text-[var(--ink)] sm:left-6 sm:top-6 short:left-3 short:top-3`}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="font-[family-name:var(--display)] text-[0.78rem] tracking-[0.16em]">
          SIGHTS OF ROME
        </h2>
        <span className="text-xs tabular-nums text-[var(--ink-soft)]">
          {found} / {n}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--line)]/40">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#c8961e] to-[#b5532c] transition-[width] duration-500"
          style={{ width: `${(100 * found) / n}%` }}
        />
      </div>
      <GoalPointer className="mt-2" />
      <div className="mt-2 flex items-center gap-1.5">
        <p className="flex-1 text-[0.6rem] text-[var(--ink-soft)]">
          Walk up to a monument to find it
        </p>
        <button
          type="button"
          className={`${chip} py-0.5 text-[0.65rem]`}
          onClick={() => city.openMap(true)}
        >
          Map
        </button>
      </div>
    </section>
  );
}

/**
 * On foot: what can be done here and how to move. Also keeps the address
 * bar linkable: `#walk` opens the page in the streets.
 */
export default function WalkHud() {
  const walking = useCity((s) => s.walking);
  const ready = useCity((s) => s.walkReady);
  const landing = useCity((s) => s.landing);
  const living = useLife((s) => s.living);

  useEffect(() => {
    if (readHash("walk") !== null) city.walk(true);
  }, []);
  useEffect(() => {
    writeHash("walk", walking ? "1" : null);
  }, [walking]);

  if (!walking || landing) return null;
  return (
    <>
      {ready && !living && <Quest />}
      {ready && <Hints />}
      {ready ? (
        <div
          className={`${card} pointer-events-none absolute bottom-6 left-6 rounded-lg px-3 py-2 text-xs text-[var(--ink-soft)] max-sm:hidden touch:hidden`}
        >
          <KeyHelp />
        </div>
      ) : (
        <p
          className={`${card} pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-xs italic text-[var(--ink-soft)]`}
        >
          Coming down into the streets…
        </p>
      )}
    </>
  );
}
