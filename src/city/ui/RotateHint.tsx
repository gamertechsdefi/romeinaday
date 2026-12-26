"use client";

import { useEffect, useState } from "react";
import { useCity } from "../state/store";
import { useTouch } from "../walk/input";
import Line from "./Line";

/** How long the reminder stays up once it has the notice line. */
const SHOWN_MS = 3500;

/** A phone turning onto its side. */
function PhoneIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6 shrink-0 animate-[turn-phone_2.8s_ease-in-out_infinite] text-[var(--terracotta)]"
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

/** The same, once, soon after setting off; turning the phone hides it. */
export default function RotateHint() {
  const ready = useCity((s) => s.walking && s.walkReady && !s.landing);
  const touch = useTouch();
  const [upright, setUpright] = useState(false);
  useEffect(() => {
    const q = window.matchMedia(
      "(orientation: portrait) and (max-width: 639px)",
    );
    const on = () => setUpright(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  if (!ready || !touch || !upright) return null;
  return (
    <Line rank="turn" ms={SHOWN_MS}>
      <PhoneIcon />
      Turn sideways for a better view
    </Line>
  );
}
