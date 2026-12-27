"use client";

import { useEffect } from "react";
import { homeStart } from "../homes/plan";
import { readHash } from "../lib/hash";
import { useLife } from "../life/store";
import { cityStop } from "../life/travel";
import { EMPEROR, GAME } from "../names";
import { city, useCity } from "../state/store";
import { PLAYER } from "../walk/player";
import { AccountLine } from "./Account";
import { KeyHelp } from "./Hints";
import { LifeButtons } from "./LifeHud";
import { RotateNote } from "./RotateHint";
import { card } from "./styles";

const STATS = [
  ["19", "monuments"],
  ["25,000", "people"],
  ["15,000", "houses"],
] as const;

/**
 * Every visit begins on foot at home, on New Street; a link to a monument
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
      const at = homeStart();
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
  "w-full rounded bg-[var(--terracotta)] px-4 py-3 font-[family-name:var(--display)] text-sm font-bold tracking-[0.16em] text-[var(--parchment)] shadow-[0_2px_10px_rgba(181,83,44,0.35)] transition-opacity hover:opacity-90 disabled:opacity-60";

const second =
  "w-full rounded border border-[var(--terracotta)] px-4 py-2 font-[family-name:var(--display)] text-xs font-bold tracking-[0.12em] text-[var(--terracotta)] transition-colors hover:bg-[var(--terracotta)]/10 disabled:opacity-60 touch:min-h-11";

/**
 * The front page, over the city itself: what this is and the ways in. It
 * stands over the player's own room, the visitor already on foot; the first
 * step (or Explore Rome) puts it away. Everything else (the sights, the
 * market, the map) is found in the streets.
 */
export default function Landing() {
  useArrival();
  const landing = useCity((s) => s.landing);
  const ready = useCity((s) => s.walkReady);
  const online = useLife((s) => s.status === "online");
  const saved = useLife((s) => s.status === "online" && s.life !== null);

  if (!landing) return null;

  return (
    <>
      {/* A wash over the room behind, so the words read; it lets clicks through. */}
      <div className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[rgba(43,33,24,0.72)] via-[rgba(43,33,24,0.35)] to-transparent max-sm:bg-gradient-to-t" />
      <section
        aria-labelledby="landing-title"
        className="pointer-events-auto absolute inset-x-4 bottom-4 flex max-h-[82dvh] flex-col sm:inset-x-auto sm:bottom-auto sm:left-12 sm:top-1/2 sm:w-[26rem] sm:-translate-y-1/2 short:left-4 short:max-h-[calc(100dvh-1.5rem)] short:w-[29rem]"
      >
        <div
          className={`${card} overflow-y-auto rounded-xl px-6 py-6 sm:px-9 sm:py-9 short:px-6 short:py-4`}
        >
          <p className="font-[family-name:var(--display)] text-[0.68rem] tracking-[0.28em] text-[var(--terracotta)]">
            AD 320
          </p>
          <h1
            id="landing-title"
            aria-label={GAME}
            className="mt-1 text-[var(--ink)]"
          >
            {/* "Rome" on a line of its own, the rest as wide below it. */}
            <span className="block text-6xl leading-none tracking-[0.2em] sm:text-7xl short:mr-2 short:inline short:text-3xl short:tracking-[0.1em]">
              {GAME.split(" ")[0].toUpperCase()}
            </span>{" "}
            <span className="block text-[1.7rem] leading-tight tracking-[0.34em] text-[var(--terracotta)] sm:text-[2.05rem] short:inline short:text-3xl short:tracking-[0.1em]">
              {GAME.split(" ").slice(1).join(" ").toUpperCase()}
            </span>
          </h1>
          <p className="mt-2 text-base italic sm:text-lg short:mt-1 short:text-sm text-[var(--ink-soft)]">
            It wasn’t built in one. Walk it in one.
          </p>
          <p className="mt-4 text-sm leading-relaxed short:mt-2 short:text-xs text-[var(--ink)]">
            Race chariots, fight in the Colosseum, trade in the markets and fly
            over it all. Your guide is the emperor himself:{" "}
            <strong className="whitespace-nowrap">{EMPEROR}</strong>.
          </p>
          <dl className="mt-5 grid grid-cols-3 gap-2 max-sm:mt-4 short:hidden max-sm:[@media(max-height:700px)]:hidden border-y border-[var(--line)]/70 py-3 text-center">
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

          <RotateNote />

          <div className="mt-6 grid gap-2 max-sm:mt-4 short:mt-3">
            <button
              type="button"
              disabled={!ready}
              onClick={() => city.showLanding(false)}
              // With a life to carry on, that comes first.
              className={saved ? `${second} order-last` : primary}
            >
              {ready
                ? saved
                  ? "JUST LOOK AROUND"
                  : "EXPLORE ROME"
                : "OPENING…"}
            </button>
            {/* A life needs the game server: offered only when it answers. */}
            <div className={online ? "" : "hidden"}>
              <LifeButtons />
              <p
                className={`mt-1 text-center text-xs text-[var(--ink-soft)] ${saved ? "hidden" : ""}`}
              >
                Work, earn and meet other players
              </p>
            </div>
          </div>
          <div className={online ? "" : "hidden"}>
            <AccountLine />
          </div>

          <KeyHelp className="mt-5 text-[0.7rem] text-[var(--ink-soft)] max-sm:hidden touch:hidden" />
          <p className="mt-4 hidden text-center text-xs text-[var(--ink-soft)] touch:block short:mt-2">
            Left thumb walks · Drag to look · Pinch to zoom
          </p>
        </div>
      </section>
    </>
  );
}
