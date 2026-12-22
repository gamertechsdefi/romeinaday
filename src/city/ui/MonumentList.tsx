"use client";

import { useState } from "react";
import { LANDMARKS } from "../data/landmarks";
import { city, useCity } from "../state/store";
import { card } from "./styles";

/** Every monument by name, and the way into the guided tour. */
export default function MonumentList() {
  const [open, setOpen] = useState(false);
  const selected = useCity((s) => s.selected);
  const touring = useCity((s) => s.tour !== null);
  const economyOpen = useCity((s) => s.economyOpen);

  return (
    <nav
      aria-label="Monuments"
      className={`${card} pointer-events-auto absolute left-4 top-[8.5rem] w-60 rounded-md sm:left-6 sm:top-[9.5rem] ${
        // On phones the info sheet has its own controls; keep the view clear.
        selected ? "max-sm:hidden" : ""
      }`}
    >
      <div className="flex items-center gap-2 p-2">
        <button
          type="button"
          onClick={() => city.startTour()}
          className="flex-1 rounded bg-[var(--terracotta)] px-3 py-1.5 font-[family-name:var(--display)] text-xs tracking-[0.12em] text-[var(--parchment)] transition-opacity hover:opacity-90"
        >
          {touring ? "RESTART TOUR" : "BEGIN THE TOUR"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="monument-list"
          title={open ? "Hide the monuments" : "List the monuments"}
          className="rounded border border-[var(--line)] px-2 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--terracotta)]"
        >
          {open ? "Hide" : "List"}
        </button>
      </div>
      <div className="px-2 pb-2">
        <button
          type="button"
          onClick={() => city.openEconomy(!economyOpen)}
          aria-pressed={economyOpen}
          className="w-full rounded border border-[var(--line)] px-3 py-1.5 font-[family-name:var(--display)] text-xs tracking-[0.12em] text-[var(--ink)] transition-colors hover:border-[var(--terracotta)] hover:text-[var(--terracotta)] aria-pressed:border-[var(--terracotta)] aria-pressed:text-[var(--terracotta)]"
        >
          THE ECONOMY
        </button>
      </div>
      {open && (
        <ol
          id="monument-list"
          className="max-h-[min(55vh,26rem)] overflow-y-auto border-t border-[var(--line)]/60 py-1"
        >
          {LANDMARKS.map((l, i) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => city.select(l.id)}
                onMouseEnter={() => city.hover(l.id)}
                onMouseLeave={() => city.hoverOut(l.id)}
                aria-current={selected === l.id}
                className={`flex w-full items-baseline gap-2 px-3 py-1 text-left text-sm transition-colors hover:bg-[var(--parchment-deep)]/60 ${
                  selected === l.id
                    ? "text-[var(--terracotta)]"
                    : "text-[var(--ink)]"
                }`}
              >
                <span className="w-5 shrink-0 text-right text-[0.65rem] tabular-nums text-[var(--ink-soft)]">
                  {i + 1}
                </span>
                {l.english}
              </button>
            </li>
          ))}
        </ol>
      )}
    </nav>
  );
}
