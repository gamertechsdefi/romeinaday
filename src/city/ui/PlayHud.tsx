"use client";

import { type ReactNode, useEffect, useState } from "react";
import { TIME } from "../arena/bout";
import { cue, DUEL, duelTime } from "../arena/duel";
import { CAR, raceOn } from "../circus/car";
import { bendPace, inBend } from "../circus/drive";
import { LAP, LAPS, OFF, runAt, TEAMS } from "../circus/race";
import { useLife } from "../life/store";
import {
  leaveDrive,
  leaveFight,
  type Playing,
  playNow,
  putAway,
  startDrive,
  startFight,
  usePlay,
} from "../play/state";
import { useCity } from "../state/store";
import { ORDINAL } from "../swim/race";
import { useTouch } from "../walk/input";
import Line, { LineBar, LineButton } from "./Line";
import { card } from "./styles";

const clock = (s: number) =>
  `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

type Look = {
  title: string;
  line: string;
  /** What to do this instant. */
  cue?: string;
  /** The horses' wind, 0..1. */
  wind?: number;
  spent?: boolean;
} | null;

function driving(): Look {
  if (!CAR.entry || CAR.home) return null;
  const { race, t, mine } = raceOn();
  const team = TEAMS[mine ?? 0].name;
  const d = CAR.d;
  if (t < OFF)
    return {
      title: "CHARIOT RACE",
      line: `You drive for the ${team}, ${LAPS} laps. Off in ${Math.ceil(OFF - t)}`,
      wind: 1,
    };
  const ahead = race.order.filter((i) => runAt(race, i, t) > d.s).length;
  const lap = Math.min(LAPS, Math.max(1, Math.floor(d.s / LAP) + 1));
  const bend = inBend(d.s + 26);
  return {
    title: `${ORDINAL[ahead]} OF 4 · LAP ${lap} OF ${LAPS}`,
    line:
      d.slide > 0.35
        ? "Too fast for the bend: you swing wide"
        : d.knock > 0.5
          ? "Wheel to wheel! Steer clear"
          : lap === LAPS
            ? "The last lap: to the white line"
            : "The inside is the short way round",
    cue: d.spent
      ? undefined
      : bend && d.v > bendPace(d.r) + 0.6
        ? "Hold them in"
        : d.r > 17 && d.s > 0 && !inBend(d.s)
          ? "Steer in"
          : !inBend(d.s) && !bend && d.wind > 0.6
            ? "Whip them on"
            : undefined,
    wind: Math.round(d.wind * 50) / 50,
    spent: d.spent,
  };
}

function fighting(): Look {
  const { fight, score } = DUEL;
  if (!fight || playNow().fought) return null;
  const t = duelTime();
  const now = cue();
  const last = score?.struck.at(-1);
  const fresh = last && t - last.t < 1.1 ? last : null;
  return {
    title: `YOU ${score?.mine ?? 0} : ${score?.his ?? 0} ${fight.foe.name.toUpperCase()}`,
    line: fresh
      ? fresh.by === "me"
        ? fresh.result === "hit"
          ? fresh.counts > 1
            ? "A heavy hit! It counts twice"
            : "A hit!"
          : fresh.result === "opened"
            ? "His shield is out of the way!"
            : "On his shield: wait for an opening, or kick it aside"
        : fresh.result === "hit"
          ? "He got through"
          : fresh.result === "away"
            ? "Out of his reach: now!"
            : "Blocked: now he is open!"
      : t < 3
        ? `First to ${fight.to} hits. Hold your shield up as his arm comes down`
        : t > TIME - 15
          ? `The umpire counts: ${Math.max(0, Math.ceil(TIME - t))}`
          : "Watch his sword arm",
    // Called out in practice, and in one's first fights.
    cue:
      fight.level < 2 && now
        ? now === "guard"
          ? "Shield!"
          : now === "near"
            ? "Step in!"
            : "Strike!"
        : undefined,
  };
}

const heading =
  "font-[family-name:var(--display)] text-[0.78rem] tracking-[0.14em] tabular-nums text-[var(--terracotta)]";

function Result({
  title,
  children,
  again,
  onAgain,
  onLeave,
}: {
  title: string;
  children: ReactNode;
  again: string;
  onAgain: () => void;
  onLeave: () => void;
}) {
  const btn =
    "pointer-events-auto rounded px-3 py-1.5 text-xs font-semibold hover:opacity-90 touch:min-h-10 touch:px-4";
  return (
    <>
      <p className={heading}>{title}</p>
      <p className="mt-0.5 text-sm">{children}</p>
      <div className="mt-1.5 flex justify-center gap-2">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onAgain}
          className={`${btn} bg-[var(--terracotta)] text-[var(--parchment)]`}
        >
          {again}
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onLeave}
          className={`${btn} border border-[var(--line)] bg-[var(--parchment)]`}
        >
          Done
        </button>
      </div>
    </>
  );
}

function Drove({ of }: { of: NonNullable<Playing["drove"]> }) {
  const { place, prize, seconds } = of;
  return (
    <Result
      title={`${place === null ? "HOME" : `${ORDINAL[place - 1]} OF 4`} · ${clock(seconds)}`}
      again="Race again"
      onAgain={startDrive}
      onLeave={() => {
        leaveDrive();
        putAway();
      }}
    >
      {place === null
        ? "The judges confer"
        : prize > 0
          ? `${place === 1 ? "The palm is yours, and" : "Your share is"} ${prize} denarii`
          : place < 4
            ? "Well driven! You have had today's prize already"
            : "Whip them on the straights, and hold them in before a bend"}
    </Result>
  );
}

function Fought({ of }: { of: NonNullable<Playing["fought"]> }) {
  const school = of.ring === "school";
  return (
    <Result
      title={`${of.won ? "YOU WIN" : "BEATEN"} ${of.mine} : ${of.his}`}
      again={school && of.won ? "Practise again" : "Fight again"}
      onAgain={() => startFight(of.ring)}
      onLeave={() => {
        leaveFight();
        putAway();
      }}
    >
      {of.prize === null
        ? "The umpire confers"
        : school
          ? of.won
            ? "The trainer lowers his sword: you are ready for the Colosseum"
            : "Wait for his blow, shield up, and strike straight after"
          : of.won
            ? of.prize > 0
              ? `${of.foe} raises a finger, and is let go. ${of.prize} denarii are yours`
              : `${of.foe} is let go. Three wins a day are paid for`
            : "You raise a finger, and Xeus lets you go with honour"}
    </Result>
  );
}

/** What to do this instant, called out over the game. */
function Cue({ children }: { children: string }) {
  const hold = children === "Shield!" || children === "Hold them in";
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[34%] flex justify-center short:top-[38%] touch:top-[13.25rem] short:touch:top-[4.5rem]">
      <p
        className={`rounded-full px-5 py-1.5 font-[family-name:var(--display)] text-lg font-bold tracking-[0.1em] text-[var(--card)] shadow-[0_3px_14px_rgba(43,33,24,0.4)] touch:px-4 touch:py-1 touch:text-base ${hold ? "bg-[#8e2f25]/90" : "bg-[#4f7a3a]/90"}`}
      >
        {children}
      </p>
    </div>
  );
}

/** The same card, as one line on a phone. */
function PhoneLine({
  shown,
  drove,
  fought,
}: {
  shown: Look;
  drove: Playing["drove"];
  fought: Playing["fought"];
}) {
  if (drove)
    return (
      <Line
        key="drove"
        rank="play"
        onDone={() => {
          leaveDrive();
          putAway();
        }}
      >
        <span>
          <strong>
            {drove.place === null ? "Home" : `${ORDINAL[drove.place - 1]} of 4`}{" "}
            · {clock(drove.seconds)}
          </strong>
          {drove.prize > 0 && ` · +${drove.prize} d`}
        </span>
        <LineButton onPress={startDrive}>Again</LineButton>
      </Line>
    );
  if (fought)
    return (
      <Line
        key="fought"
        rank="play"
        onDone={() => {
          leaveFight();
          putAway();
        }}
      >
        <span>
          <strong>
            {fought.won ? "You win" : "Beaten"} {fought.mine} : {fought.his}
          </strong>
          {!!fought.prize && ` · +${fought.prize} d`}
          {fought.ring === "school" &&
            fought.won &&
            " · the Colosseum is open to you"}
        </span>
        <LineButton onPress={() => startFight(fought.ring)}>Again</LineButton>
      </Line>
    );
  if (!shown) return null;
  return (
    <Line key="on" rank="play" fixed>
      <span className="min-w-0">
        <strong className="block tabular-nums">{shown.title}</strong>
        <span className="tabular-nums">{shown.line}</span>
      </span>
      {shown.wind !== undefined && (
        <LineBar
          share={shown.wind}
          colour={shown.spent || shown.wind < 0.25 ? "#e0694f" : "#e0a21f"}
        />
      )}
    </Line>
  );
}

/** Driving in the Circus, and fighting on the sand: how it goes, and how it
 * went. */
export default function PlayHud() {
  const ready = useCity(
    (s) => s.walking && s.walkReady && !s.landing && !s.mapOpen,
  );
  const living = useLife((s) => s.living);
  const mode = usePlay((s) => s.mode);
  const drove = usePlay((s) => s.drove);
  const fought = usePlay((s) => s.fought);
  const [shown, setShown] = useState<Look>(null);

  useEffect(() => {
    if (mode !== "drive" && mode !== "fight") return setShown(null);
    const see = () => setShown(mode === "drive" ? driving() : fighting());
    see();
    const t = window.setInterval(see, 80);
    return () => window.clearInterval(t);
  }, [mode]);

  // Off the sand, or the track: the card goes too, before long.
  const past = mode === null && (!!drove || !!fought);
  useEffect(() => {
    if (!past) return;
    const t = window.setTimeout(putAway, 9000);
    return () => window.clearTimeout(t);
  }, [past]);

  const touch = useTouch();
  if (!ready || (!shown && !drove && !fought)) return null;
  if (touch)
    return (
      <>
        <PhoneLine shown={shown} drove={drove} fought={fought} />
        {shown?.cue && <Cue>{shown.cue}</Cue>}
      </>
    );
  return (
    <>
      <div
        className={`pointer-events-none absolute inset-x-0 top-6 flex justify-center px-3 sm:pl-[20.5rem] sm:pr-[13rem] short:top-3 short:pl-[20.5rem] short:pr-[8.5rem] ${living ? "max-sm:top-[17rem]" : "max-sm:top-[11.5rem]"}`}
      >
        <div
          className={`${card} max-w-md rounded-lg px-4 py-2 text-center text-[var(--ink)]`}
        >
          {drove ? (
            <Drove of={drove} />
          ) : fought ? (
            <Fought of={fought} />
          ) : (
            shown && (
              <>
                <p className={heading}>{shown.title}</p>
                <p className="mt-0.5 text-sm tabular-nums">{shown.line}</p>
                {shown.wind !== undefined && (
                  <div className="mt-1.5 flex items-center gap-2 text-[0.62rem] tracking-[0.1em] text-[var(--ink-soft)]">
                    <span className="w-[5.6rem] text-left">
                      {shown.spent ? "HORSES BLOWN" : "HORSES' WIND"}
                    </span>
                    <div className="h-2 min-w-24 flex-1 overflow-hidden rounded-full bg-[rgba(43,33,24,0.16)]">
                      <div
                        className={`h-full rounded-full transition-[width] duration-150 ${shown.spent || shown.wind < 0.25 ? "bg-[#b5402c]" : "bg-[#b8862f]"}`}
                        style={{ width: `${shown.wind * 100}%` }}
                      />
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </div>
      </div>
      {shown?.cue && <Cue>{shown.cue}</Cue>}
    </>
  );
}
