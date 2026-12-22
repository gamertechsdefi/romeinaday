"use client";

import type { RefObject } from "react";
import { useCity } from "../state/store";
import EconomyPanel from "./EconomyPanel";
import HoverTip from "./HoverTip";
import InfoPanel from "./InfoPanel";
import MonumentList from "./MonumentList";
import PersonCard from "./PersonCard";
import { card } from "./styles";
import TimeControl from "./TimeControl";

type Props = {
  compassRef: RefObject<HTMLDivElement | null>;
};

export default function Overlay({ compassRef }: Props) {
  // On phones the bottom of the screen holds one sheet at a time.
  const sheet = useCity(
    (s) => s.selected !== null || s.person !== null || s.economyOpen,
  );
  return (
    <>
      <header
        className={`${card} pointer-events-none absolute left-4 top-4 rounded-md px-5 py-4 sm:left-6 sm:top-6`}
      >
        <h1 className="text-4xl tracking-[0.28em] text-[var(--ink)] sm:text-5xl">
          ROMA
        </h1>
        <p className="mt-1 font-[family-name:var(--display)] text-xs tracking-[0.22em] text-[var(--terracotta)]">
          URBS AETERNA · AD 320
        </p>
        <p className="mt-2 text-sm italic text-[var(--ink-soft)]">
          Rome wasn’t built in a day.
        </p>
      </header>

      <div
        className={`${card} pointer-events-none absolute right-4 top-4 flex size-16 items-center justify-center rounded-full sm:right-6 sm:top-6`}
        title="North"
      >
        <div ref={compassRef} className="relative size-12">
          <svg viewBox="0 0 48 48" className="size-12" aria-hidden="true">
            <text
              x="24"
              y="10"
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="#b5532c"
              fontFamily="var(--display)"
            >
              N
            </text>
            <polygon points="24,13 28,26 24,24 20,26" fill="#b5532c" />
            <polygon points="24,41 28,26 24,28 20,26" fill="#6b5a45" />
          </svg>
        </div>
      </div>

      <MonumentList />
      <InfoPanel />
      <EconomyPanel />
      <PersonCard />
      <HoverTip />
      <TimeControl />

      <footer
        className={`${card} pointer-events-none absolute bottom-4 left-4 rounded-md px-3 py-2 text-xs text-[var(--ink-soft)] sm:bottom-6 sm:left-6 ${sheet ? "max-sm:hidden" : ""}`}
      >
        <span className="hidden sm:inline">
          Click a monument to learn its story, or a person to meet them · Drag
          to rotate · Right-drag to pan · Scroll to zoom
        </span>
        <span className="sm:hidden">
          Tap a monument or a person · Drag to rotate · Two fingers to pan and
          zoom
        </span>
      </footer>
    </>
  );
}
