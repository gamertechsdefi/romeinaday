"use client";

import { useEffect } from "react";
import { museumStart } from "../artifact/plan";
import { readHash } from "../lib/hash";
import { useLife } from "../life/store";
import { cityStop } from "../life/travel";
import { city, useCity } from "../state/store";
import { PLAYER } from "../walk/player";
import { LifeButtons } from "./LifeHud";
import { card } from "./styles";

const STATS = [
  ["19", "monuments"],
  ["25,000", "people"],
  ["15,000", "houses"],
] as const;

/**
 * Every visit begins on foot in Artifact, the museum; a link to a monument
 * (#landmark=…) begins beside it instead, with its story open.
 */
function useArrival() {
  useEffect(() => {
    const linked = readHash("landmark");
    const stop = linked ? cityStop(`landmark:${linked}`) : null;
    if (linked && stop && !PLAYER.placed) {
      PLAYER.x = stop.x;
      PLAYER.z = stop.z;
      PLAYER.yaw = stop.yaw;
      PLAYER.placed = true;
      city.showLanding(false);
      city.walk(true);
      city.select(linked);
      return;
    }
    if (!PLAYER.placed) {
      const at = museumStart();
      PLAYER.x = at.x;
      PLAYER.z = at.z;
      PLAYER.yaw = at.yaw;
      PLAYER.standFrom = at.y;
      PLAYER.placed = true;
    }
    city.walk(true);
  }, []);
}

const primary =
  "w-full rounded bg-[var(--terracotta)] px-4 py-2.5 font-[family-name:var(--display)] text-sm tracking-[0.16em] text-[var(--parchment)] transition-opacity hover:opacity-90 disabled:opacity-60";

/**
 * The front page, over the city itself: what this is and the ways in. It
 * stands over the museum's hall, the visitor already on foot; the first
 * step (or Start walking) puts it away. Everything else (the sights, the
 * market, the map) is found in the streets.
 */
export default function Landing() {
  useArrival();
  const landing = useCity((s) => s.landing);
  const ready = useCity((s) => s.walkReady);
  const online = useLife((s) => s.status === "online");

  if (!landing) return null;

  return (
    <>
      {/* A wash over the hall behind, so the words read; it lets clicks through. */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[rgba(43,33,24,0.72)] via-[rgba(43,33,24,0.35)] to-transparent max-sm:bg-gradient-to-t" />
      <section
        aria-labelledby="landing-title"
        className="pointer-events-auto absolute inset-x-4 bottom-4 flex max-h-[78vh] flex-col sm:inset-x-auto sm:bottom-auto sm:left-12 sm:top-1/2 sm:w-[26rem] sm:-translate-y-1/2"
      >
        <div
          className={`${card} overflow-y-auto rounded-lg px-7 py-7 sm:px-9 sm:py-9`}
        >
          <p className="font-[family-name:var(--display)] text-[0.68rem] tracking-[0.28em] text-[var(--terracotta)]">
            URBS AETERNA · AD 320
          </p>
          <h1
            id="landing-title"
            className="mt-1 text-6xl tracking-[0.28em] text-[var(--ink)] sm:text-7xl"
          >
            ROMA
          </h1>
          <p className="mt-2 text-lg italic text-[var(--ink-soft)]">
            Rome wasn’t built in a day. Walk it in one.
          </p>
          <p className="mt-4 text-sm leading-relaxed text-[var(--ink)]">
            The city as it stood under Constantine, street by street: the
            Colosseum and the Forum, the baths and the aqueducts, and thousands
            of people going about their day. You are standing in{" "}
            <strong>Artifact</strong>, the city’s museum. Step out through the
            portico and find the {STATS[0][0]} sights of Rome, or let an exhibit
            take you straight to one.
          </p>
          <dl className="mt-5 grid grid-cols-3 gap-2 border-y border-[var(--line)]/70 py-3 text-center">
            {STATS.map(([n, what]) => (
              <div key={what}>
                <dt className="sr-only">{what}</dt>
                <dd className="font-[family-name:var(--display)] text-xl text-[var(--ink)]">
                  {n}
                </dd>
                <dd className="text-[0.65rem] tracking-[0.12em] text-[var(--ink-soft)]">
                  {what.toUpperCase()}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-6 grid gap-2">
            <button
              type="button"
              disabled={!ready}
              onClick={() => city.showLanding(false)}
              className={primary}
            >
              {ready ? "START WALKING" : "OPENING THE MUSEUM…"}
            </button>
            {/* A life needs the game server: offered only when it answers. */}
            <div className={online ? "" : "hidden"}>
              <LifeButtons />
            </div>
          </div>

          <p className="mt-5 text-[0.7rem] text-[var(--ink-soft)]">
            <span className="hidden sm:inline">
              W A S D to walk · Shift to run · E at an exhibit to go there · M
              for the map · Drag to look around
            </span>
            <span className="sm:hidden">Drag to look around</span>
          </p>
        </div>
      </section>
    </>
  );
}
