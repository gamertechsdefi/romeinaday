"use client";

import type { ReactNode } from "react";
import { useCity } from "../state/store";
import { INPUT } from "../walk/input";
import { card } from "./styles";

/** A key, drawn as a keycap. */
export function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-5 items-center justify-center rounded border border-b-2 border-[var(--line)] bg-[var(--parchment)] px-1.5 py-px font-sans text-[0.65rem] font-semibold not-italic text-[var(--ink)]">
      {children}
    </kbd>
  );
}

const KEYS = [
  ["W A S D", "walk"],
  ["Shift", "run"],
  ["Space", "jump"],
  ["Drag", "look"],
  ["M", "map"],
] as const;

export function KeyHelp({ className = "" }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-3 gap-y-1.5 ${className}`}>
      {KEYS.map(([key, does]) => (
        <li key={key} className="flex items-center gap-1.5">
          <Key>{key}</Key> {does}
        </li>
      ))}
    </ul>
  );
}

/**
 * One thing to do here. Hints that begin with their key ("E · Take a seat")
 * are buttons, so a tap or a click does what the key does.
 */
function Hint({ hint }: { hint: string }) {
  const [, key, text] = /^([ER]) · (.*)$/.exec(hint) ?? [null, null, hint];
  const shape =
    "rounded-full px-4 py-1.5 text-xs font-medium tracking-[0.02em]";
  if (!key)
    return <span className={`${card} ${shape} text-[var(--ink)]`}>{text}</span>;
  return (
    <button
      type="button"
      // Keep the focus off it, or the space bar would press it again.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        if (key === "E") INPUT.use = true;
        else INPUT.alt = true;
      }}
      className={`${card} ${shape} pointer-events-auto flex items-center gap-2 text-[var(--ink)] transition-transform hover:border-[var(--terracotta)] active:scale-95 touch:min-h-11 touch:border-[var(--terracotta)] touch:bg-[var(--terracotta)] touch:px-5 touch:text-sm touch:text-[var(--card)]`}
    >
      <span className="touch:hidden">
        <Key>{key}</Key>
      </span>
      {text}
    </button>
  );
}

/** What can be done where the player stands, below the figure. */
export default function Hints() {
  const hint = useCity((s) => s.walkHint);
  const alt = useCity((s) => s.walkAlt);
  if (!hint) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-24 flex flex-wrap justify-center gap-2 px-4 touch:bottom-[11.5rem] short:touch:inset-x-44 short:touch:bottom-24">
      <Hint hint={hint} />
      {alt && <Hint hint={alt} />}
    </div>
  );
}
