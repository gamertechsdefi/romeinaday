"use client";

import { useEffect } from "react";
import { homeStart } from "../homes/plan";
import { readHash } from "../lib/hash";
import type { Sex } from "../life/model";
import { lifeActions, useLife } from "../life/store";
import { cityStop } from "../life/travel";
import { EMPEROR, GAME } from "../names";
import { gameServer } from "../net/socket";
import { city, useCity } from "../state/store";
import { loadGuise, setGuise, useGuise } from "../walk/guise";
import { PLAYER } from "../walk/player";
import { AccountLine } from "./Account";
import { RotateNote } from "./RotateHint";
import { card, chip } from "./styles";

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
    loadGuise();
    // At once, to know whether there is a life to go back to.
    lifeActions.connect();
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

/** A way in: what it is, and in a few words what it means. */
function Way({
  title,
  about,
  first = false,
  disabled,
  onClick,
}: {
  title: string;
  about: string;
  /** The one most will want. */
  first?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full rounded border border-[var(--terracotta)] px-4 py-2.5 text-center transition disabled:opacity-60 short:py-1.5 ${
        first
          ? "bg-[var(--terracotta)] text-[var(--parchment)] shadow-[0_2px_10px_rgba(181,83,44,0.35)] hover:opacity-90"
          : "text-[var(--terracotta)] hover:bg-[var(--terracotta)]/10"
      }`}
    >
      <span className="block font-[family-name:var(--display)] text-sm font-bold tracking-[0.14em]">
        {title}
      </span>
      <span
        className={`block text-xs ${first ? "" : "text-[var(--ink-soft)]"}`}
      >
        {about}
      </span>
    </button>
  );
}

const SEXES: [Sex, string][] = [
  ["male", "Man"],
  ["female", "Woman"],
];

/** Who walks: the body behind the page changes at once. */
function Who() {
  const { sex } = useGuise();
  return (
    <fieldset className="flex items-center gap-2">
      <legend className="sr-only">Your character</legend>
      <span
        aria-hidden="true"
        className="flex-1 font-[family-name:var(--display)] text-[0.68rem] tracking-[0.14em] text-[var(--ink-soft)]"
      >
        WALK AS A
      </span>
      {SEXES.map(([s, name]) => (
        <button
          key={s}
          type="button"
          aria-pressed={sex === s}
          onClick={() => setGuise({ sex: s })}
          className={`${chip} min-w-20 py-1.5 ${sex === s ? "border-[var(--terracotta)] bg-[var(--terracotta)]/10 font-semibold text-[var(--terracotta)]" : ""}`}
        >
          {name}
        </button>
      ))}
    </fieldset>
  );
}

/** The ways in: as a visitor, or as a player with a life of their own. */
function Ways() {
  const ready = useCity((s) => s.walkReady);
  const begun = useCity((s) => s.begun);
  const status = useLife((s) => s.status);
  const name = useLife((s) => s.life?.character.name);
  const online = status === "online";
  const saved = online && !!name;

  const visit = (
    <Way
      title={
        !ready ? "OPENING…" : begun ? "BACK TO THE STREETS" : "EXPLORE ROME"
      }
      about="As a visitor. Nothing to sign up for."
      first={!saved}
      disabled={!ready}
      onClick={() => city.showLanding(false)}
    />
  );
  return (
    <div className="mt-5 grid gap-2 max-sm:mt-4 short:mt-3">
      {!saved && <Who />}
      {saved ? (
        <>
          <Way
            title={`CONTINUE AS ${(name.split(" ")[1] ?? name).toUpperCase()}`}
            about="As a player, where you left off."
            first
            onClick={() => lifeActions.resume()}
          />
          {visit}
        </>
      ) : (
        <>
          {visit}
          {online && (
            <Way
              title="START A LIFE"
              about="As a player. Work, earn and meet others."
              onClick={() => lifeActions.create(true)}
            />
          )}
        </>
      )}
      {online ? (
        <AccountLine />
      ) : (
        status !== "idle" &&
        gameServer() && (
          <p
            aria-live="polite"
            className="text-center text-xs text-[var(--ink-soft)]"
          >
            {status === "connecting"
              ? "Looking for the other players…"
              : "Playing with others is closed just now. You can still explore."}
          </p>
        )
      )}
      {saved && (
        <button
          type="button"
          className="justify-self-center text-xs text-[var(--ink-soft)] underline underline-offset-2 hover:text-[var(--terracotta)] touch:min-h-9"
          onClick={() => {
            if (
              window.confirm(
                `Start again? ${name}'s life will be lost for good.`,
              )
            ) {
              lifeActions.forget();
              lifeActions.create(true);
            }
          }}
        >
          Start again as someone new
        </button>
      )}
    </div>
  );
}

/**
 * The front page, over the city itself: what this is and the ways in. It
 * stands over the player's own room, the visitor already on foot; the first
 * step (or Explore Rome) puts it away. Everything else (the sights, the
 * market, the map) is found in the streets.
 */
export default function Landing() {
  useArrival();
  const landing = useCity((s) => s.landing);
  const creating = useLife((s) => s.creating);

  // The form for a new life takes its place.
  if (!landing || creating) return null;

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

          <Ways />

          <p className="mt-4 hidden text-center text-xs text-[var(--ink-soft)] touch:block short:mt-2">
            Left thumb walks · Drag to look · Pinch to zoom
          </p>
        </div>
      </section>
    </>
  );
}
