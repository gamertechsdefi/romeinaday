"use client";

import { useEffect, useState } from "react";
import { useCrime } from "../crime/state";
import { useLife } from "../life/store";
import { serverNow } from "../net/presence";
import { useCity } from "../state/store";
import { LENGTH } from "../swim/place";
import { fieldOf, ORDINAL, swum } from "../swim/race";
import { enterRace, putAway, swimNow, useSwim } from "../swim/state";
import { STROKE } from "../swim/stroke";
import { useTouch } from "../walk/input";
import Line, { LineButton } from "./Line";
import { card } from "./styles";

/** How long the result stays up. */
const SHOWN_MS = 14_000;

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

type Look = { title: string; line: string } | null;

function look(): Look {
  const { race } = swimNow();
  if (!race) return null;
  const t = (serverNow() - race.start) / 1000;
  if (t < 0)
    return {
      title: "SWIMMING RACE",
      line: `Over to the red floats and back. Off in ${Math.ceil(-t)}`,
    };
  const u = Math.min(LENGTH, Math.max(0, race.u));
  const done = race.turned ? LENGTH * 2 - u : u;
  const ahead = fieldOf(race.heat).filter((s) => swum(s, t) > done).length;
  return {
    title: `${ORDINAL[ahead]} OF 6 · ${clock(t)}`,
    line: race.turned
      ? `Home to the corks: ${Math.round(u)} m`
      : `To the red floats: ${Math.round(LENGTH - u)} m`,
  };
}

function Breath() {
  const [left, setLeft] = useState({ breath: 1, spent: false });
  useEffect(() => {
    const t = window.setInterval(
      () =>
        setLeft({
          breath: Math.round(STROKE.breath * 50) / 50,
          spent: STROKE.spent,
        }),
      120,
    );
    return () => window.clearInterval(t);
  }, []);
  const low = left.spent || left.breath < 0.25;
  return (
    <div className="mt-1.5 flex items-center gap-2 text-[0.62rem] tracking-[0.1em] text-[var(--ink-soft)]">
      <span className="w-[5.6rem] text-left">
        {left.spent ? "OUT OF BREATH" : "BREATH"}
      </span>
      <div className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-[rgba(43,33,24,0.16)]">
        <div
          className={`h-full rounded-full transition-[width] duration-150 ${low ? "bg-[#b5402c]" : "bg-[#3f7f8c]"}`}
          style={{ width: `${left.breath * 100}%` }}
        />
      </div>
    </div>
  );
}

/** In the river: the breath left, and how the race goes. */
export default function SwimHud() {
  const ready = useCity(
    (s) => s.walking && s.walkReady && !s.landing && !s.mapOpen,
  );
  const living = useLife((s) => s.living);
  const wet = useSwim((s) => s.wet);
  const racing = useSwim((s) => s.race !== null);
  const result = useSwim((s) => s.result);
  // The stars hang in the same place, and matter more.
  const wanted = useCrime((s) => s.stars > 0);
  const [shown, setShown] = useState<Look>(null);

  useEffect(() => {
    if (!racing) return setShown(null);
    const see = () => setShown(look());
    see();
    const t = window.setInterval(see, 100);
    return () => window.clearInterval(t);
  }, [racing]);

  useEffect(() => {
    if (!result) return;
    const t = window.setTimeout(putAway, SHOWN_MS);
    return () => window.clearTimeout(t);
  }, [result]);

  const touch = useTouch();
  if (!ready || wanted || (!wet && !result && !shown)) return null;
  if (touch) {
    if (result)
      return (
        <Line key="result" rank="play" onDone={putAway}>
          <span>
            <strong>
              {result.place === null
                ? "Home"
                : `${ORDINAL[result.place - 1]} of 6`}{" "}
              · {clock(result.seconds)}
            </strong>
            {result.prize > 0 && ` · +${result.prize} d`}
            {result.best && " · your best"}
          </span>
          <LineButton onPress={() => enterRace()}>Again</LineButton>
        </Line>
      );
    return shown ? (
      <Line key="race" rank="play" fixed>
        <strong className="shrink-0 tabular-nums">{shown.title}</strong>
        <span className="tabular-nums">{shown.line}</span>
      </Line>
    ) : null;
  }
  const heading =
    "font-[family-name:var(--display)] text-[0.78rem] tracking-[0.14em] tabular-nums text-[var(--terracotta)]";
  return (
    <div
      className={`pointer-events-none absolute inset-x-0 top-6 flex justify-center px-3 sm:pl-[20.5rem] sm:pr-[13rem] short:top-3 short:pl-[20.5rem] short:pr-[8.5rem] ${living ? "max-sm:top-[17rem]" : "max-sm:top-[11.5rem]"}`}
    >
      <div
        className={`${card} max-w-md rounded-lg px-4 py-2 text-center text-[var(--ink)]`}
      >
        {result ? (
          <>
            <p className={heading}>
              {result.place === null
                ? "HOME"
                : `${ORDINAL[result.place - 1]} OF 6`}{" "}
              · {clock(result.seconds)}
            </p>
            <p className="mt-0.5 text-sm">
              {result.prize > 0
                ? `The prize is ${result.prize} denarii`
                : result.place === null
                  ? "The judges confer"
                  : result.place <= 3
                    ? "Well swum! You have had today's prize already"
                    : "The first three win a prize: save some breath for the way home"}
              {result.best && ". Your best time yet!"}
            </p>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => enterRace()}
              className="pointer-events-auto mt-1.5 rounded bg-[var(--terracotta)] px-3 py-1.5 text-xs font-semibold text-[var(--parchment)] hover:opacity-90 touch:min-h-9"
            >
              Swim again
            </button>
          </>
        ) : (
          <>
            {shown && (
              <>
                <p className={heading}>{shown.title}</p>
                <p className="mt-0.5 text-sm tabular-nums">{shown.line}</p>
              </>
            )}
            {wet && <Breath />}
          </>
        )}
      </div>
    </div>
  );
}
