"use client";

import { useEffect, useState } from "react";
import { useCity } from "../state/store";
import { card } from "./styles";

/** How long the reminder stays up once the player is walking. */
const SHOWN_MS = 9000;

/** A phone turning onto its side. */
function PhoneIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-7 shrink-0 animate-[turn-phone_2.8s_ease-in-out_infinite] text-[var(--terracotta)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="7" y="2.5" width="10" height="19" rx="2.2" />
      <path d="M11 18.5h2" />
    </svg>
  );
}

/** On the front page: only on a phone held upright. */
export function RotateNote() {
  return (
    <p className="mt-4 hidden items-center gap-3 rounded-lg border border-[var(--terracotta)]/40 bg-[var(--parchment)] px-3 py-2 text-sm text-[var(--ink)] max-sm:touch:portrait:flex">
      <PhoneIcon />
      <span>
        <strong>Turn your phone sideways</strong> for the best view of the city.
      </span>
    </p>
  );
}

/** The same, for a while after setting off; turning the phone hides it. */
export default function RotateHint() {
  const ready = useCity((s) => s.walking && s.walkReady && !s.landing);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!ready || done) return;
    const t = window.setTimeout(() => setDone(true), SHOWN_MS);
    return () => window.clearTimeout(t);
  }, [ready, done]);
  if (!ready || done) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[17rem] z-[5] hidden justify-center px-4 max-sm:touch:portrait:flex">
      <div
        aria-live="polite"
        className={`${card} pointer-events-auto flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 text-sm text-[var(--ink)]`}
      >
        <PhoneIcon />
        Turn sideways for a better view
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => setDone(true)}
          className="flex size-10 items-center justify-center rounded-full text-lg text-[var(--ink-soft)]"
        >
          ×
        </button>
      </div>
    </div>
  );
}
