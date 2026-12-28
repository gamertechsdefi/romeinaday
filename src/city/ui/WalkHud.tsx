"use client";

import { useEffect } from "react";
import { openPanel, useCrime } from "../crime/state";
import { LANDMARKS } from "../data/landmarks";
import { readHash, writeHash } from "../lib/hash";
import { lifeActions, useLife } from "../life/store";
import { city, useCity } from "../state/store";
import { useTouch } from "../walk/input";
import { useGuide } from "../xeus/guide";
import Bag from "./Bag";
import GoalPointer from "./GoalPointer";
import Hints, { KeyHelp } from "./Hints";
import PhoneHud from "./PhoneHud";
import StallPanel from "./StallPanel";
import { card, chip } from "./styles";
import { Purse, Vital } from "./Vitals";

/** Without a life: the sights still to find, and the way to the next. */
function Quest() {
  const found = useCity((s) => s.discovered.length);
  const n = LANDMARKS.length;
  const health = useCrime((s) => s.health);
  const purse = useCrime((s) => s.purse);
  const online = useLife((s) => s.status === "online");
  const saved = useLife((s) => s.life !== null);
  return (
    <section
      aria-label="Sights of Rome"
      className={`${card} pointer-events-auto absolute left-3 right-[8.75rem] top-3 rounded-lg sm:right-auto sm:w-64 px-3.5 py-3 text-sm text-[var(--ink)] sm:left-6 sm:top-6 short:left-3 short:top-3`}
    >
      <div className="flex items-center justify-between">
        <h2 className="font-[family-name:var(--display)] whitespace-nowrap text-[0.74rem] tracking-[0.06em]">
          SIGHTS OF ROME
        </h2>
        <span className="flex items-center gap-2 text-xs tabular-nums text-[var(--ink-soft)]">
          {found} / {n}
          <Purse denarii={purse} />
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
        <div className="mr-1 flex-1">
          <Vital kind="health" label="HEALTH" low="DYING" value={health} />
        </div>
        <button
          type="button"
          className={`${chip} py-0.5 text-[0.65rem]`}
          onClick={() => openPanel("bag")}
        >
          Bag
        </button>
        <button
          type="button"
          className={`${chip} py-0.5 text-[0.65rem]`}
          onClick={() => city.openMap(true)}
        >
          Map
        </button>
      </div>
      <div className="mt-2 flex items-center gap-1.5 border-t border-[var(--line)]/60 pt-2 text-[0.65rem]">
        <span className="flex-1 italic text-[var(--ink-soft)]">Visiting</span>
        <button
          type="button"
          className={`${chip} py-0.5 text-[0.65rem]`}
          onClick={() => city.showLanding(true)}
        >
          Front page
        </button>
        {online && (
          <button
            type="button"
            className={`${chip} border-[var(--terracotta)] py-0.5 text-[0.65rem] text-[var(--terracotta)]`}
            title="Your own name, work and coins, among other players"
            onClick={() => lifeActions.join()}
          >
            {saved ? "Continue my life" : "Start a life"}
          </button>
        )}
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
  const touch = useTouch();
  const talking = useGuide((g) => g.open);

  useEffect(() => {
    if (readHash("walk") !== null) city.walk(true);
  }, []);
  useEffect(() => {
    writeHash("walk", walking ? "1" : null);
  }, [walking]);

  if (!walking || landing) return null;
  return (
    <>
      {ready && touch && <PhoneHud />}
      {ready && !living && !touch && <Quest />}
      {ready && <Hints />}
      {ready && <Bag />}
      {ready && <StallPanel />}
      {ready ? (
        <div
          className={`${card} pointer-events-none absolute bottom-6 left-6 rounded-lg px-3 py-2 text-xs text-[var(--ink-soft)] max-sm:hidden touch:hidden ${talking ? "hidden" : ""}`}
        >
          <KeyHelp />
        </div>
      ) : (
        <p
          className={`${card} pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-xs italic text-[var(--ink-soft)]`}
        >
          Entering the streets…
        </p>
      )}
    </>
  );
}
