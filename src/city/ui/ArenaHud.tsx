"use client";

import { useEffect, useState } from "react";
import { eventAt } from "../arena/events";
import { showTime, useWatching } from "../arena/state";
import { VENUES } from "../arena/venues";
import { floorHint } from "../artifact/plan";
import { useCrime } from "../crime/state";
import { useLife } from "../life/store";
import { usePlay } from "../play/state";
import { useCity } from "../state/store";
import { INPUT, useTouch } from "../walk/input";
import { PLAYER } from "../walk/player";
import Commentator from "./Commentator";
import { Key } from "./Hints";
import Line, { LineButton } from "./Line";
import { card } from "./styles";

/** From this near, metres, passers-by are told what is on. */
const HEARD = 100;
const CALL = {
  colosseum: [
    "GLADIATORS TODAY",
    "They are fighting in the Colosseum: walk in, it's free",
  ],
  circus: [
    "CHARIOT RACES TODAY",
    "They are racing in the Circus Maximus: it's free",
  ],
} as const;

type Shown = { inside: boolean; title: string; line: string };

function look(): Shown | null {
  const { x, z } = PLAYER;
  // In the museum it would hang over the great screen.
  if (floorHint(x, z) !== undefined) return null;
  const venue =
    VENUES.find((v) => v.inside(x, z)) ??
    VENUES.find((v) => v.away(x, z) < HEARD);
  if (!venue) return null;
  const inside = venue.inside(x, z);
  const [title, line] = inside
    ? eventAt(venue.id, showTime()).caption()
    : CALL[venue.id];
  return { inside, title, line };
}

/**
 * At the Colosseum and the Circus: what is on and how it goes, and how
 * many players are watching (only the number: each watches alone).
 */
export default function ArenaHud() {
  const ready = useCity(
    (s) => s.walking && s.walkReady && !s.landing && !s.mapOpen,
  );
  const living = useLife((s) => s.living);
  const watching = useWatching();
  // The watch at your heels matters more than what is on.
  const wanted = useCrime(
    (s) =>
      s.stars > 0 ||
      !!s.note ||
      !!s.hand ||
      s.downed ||
      s.beaten > 0 ||
      s.cells > 0,
  );
  // Their own race or bout has a card of its own (PlayHud.tsx).
  const playing = usePlay((s) => s.mode !== null || !!s.drove || !!s.fought);
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    if (!ready) return;
    const see = () =>
      setShown((was) => {
        const now = look();
        return was?.title === now?.title && was?.line === now?.line ? was : now;
      });
    see();
    const t = window.setInterval(see, 250);
    return () => window.clearInterval(t);
  }, [ready]);

  const touch = useTouch();
  // In a seat there is a button for it already.
  const seated = useCity((s) => s.walkHint === "E · Leave the show");

  // The commentator is there from the start: the first tap lets him speak.
  const inside = ready && !!shown?.inside;
  if (!ready || !shown || wanted || playing)
    return <Commentator inside={false} />;
  if (touch)
    return (
      <>
        <Line
          key={shown.inside ? "inside" : shown.title}
          rank="show"
          ms={shown.inside ? undefined : 4000}
        >
          <span className="min-w-0">
            <span className="block text-[0.65rem] tracking-[0.1em] text-[#f0c55a]">
              {shown.title}
            </span>
            {shown.line}
          </span>
          {shown.inside && !seated && (
            <LineButton
              onPress={() => {
                INPUT.leave = true;
              }}
            >
              Leave
            </LineButton>
          )}
        </Line>
        <div className="pointer-events-none absolute right-3 top-[13.25rem] short:top-[9.5rem] [&_button]:mt-0">
          <Commentator inside={inside} />
        </div>
      </>
    );
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 top-6 flex justify-center px-3 sm:pl-[20.5rem] sm:pr-[13rem] short:top-3 short:pl-[20.5rem] short:pr-[8.5rem] ${living ? "max-sm:top-[17rem]" : "max-sm:top-[11.5rem]"}`}
    >
      <div
        className={`${card} max-w-md rounded-lg px-4 py-2 text-center text-[var(--ink)]`}
      >
        <p className="font-[family-name:var(--display)] text-[0.72rem] tracking-[0.14em] text-[var(--terracotta)]">
          {shown.title}
        </p>
        <p className="mt-0.5 text-sm">{shown.line}</p>
        {shown.inside && watching !== null && (
          <p className="mt-0.5 text-[0.68rem] tabular-nums text-[var(--ink-soft)]">
            {watching === 1
              ? "No other players watching now"
              : `${watching.toLocaleString("en")} watching now`}
          </p>
        )}
        <Commentator inside={inside} />
        {shown.inside && (
          <button
            type="button"
            // Keep the focus off it, or the space bar would press it again.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              INPUT.leave = true;
            }}
            className="pointer-events-auto ml-1.5 mt-1.5 inline-flex items-center gap-1.5 rounded border border-[var(--line)] bg-[var(--parchment)] px-2.5 py-1 text-xs font-medium hover:border-[var(--terracotta)]"
          >
            <Key>L</Key> Leave the show
          </button>
        )}
      </div>
    </div>
  );
}
