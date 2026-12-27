"use client";

import type { ReactNode } from "react";
import { useCrime } from "../crime/state";
import { useLife } from "../life/store";
import { usePlay } from "../play/state";
import { useHorse } from "../ride/horse";
import { SNATCH } from "../ride/snatch";
import { useCity } from "../state/store";
import { useSwim } from "../swim/state";
import { INPUT, useTouch } from "../walk/input";
import { useGuide } from "../xeus/guide";
import Line from "./Line";
import { card } from "./styles";

/** Whether there is a weapon in hand. */
export function useArmed() {
  const living = useLife((s) => s.living);
  const mine = useLife((s) => !!s.life?.kit.weapon);
  const visitor = useCrime((s) => !!s.kit.weapon);
  return living ? mine : visitor;
}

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
  ["B", "bag"],
  ["Q", "ask Xeus"],
] as const;

/** And, in a life. */
const LIVING = [
  ["F", "eat"],
  ["T", "travel"],
] as const;

/** What the keys do in the middle of something. */
const DRIVING = [
  ["A D", "steer"],
  ["Shift", "whip"],
  ["S", "hold in"],
] as const;
const FIGHTING = [
  ["Space", "shield"],
  ["X", "strike (hold: heavy)"],
  ["C", "kick shield"],
  ["Z", "dodge"],
  ["W A S D", "step"],
] as const;
/** All that is said of the rest, with somebody within reach. */
const BUSY = ["W A S D", "Shift", "H"];
/** On foot, then. */
const BRAWLING = [
  ["C", "kick"],
  ["V", "guard"],
  ["Z", "dodge"],
] as const;
const ROWING = [
  ["W A S D", "scull"],
  ["Shift", "pull hard"],
  ["Drag", "look"],
  ["M", "map"],
  ["Q", "ask Xeus"],
] as const;

const FLYING = [
  ["Space", "rise"],
  ["Shift", "come down"],
  ["W A S D", "steer"],
  ["Drag", "look"],
  ["Scroll", "zoom"],
  ["M", "map"],
] as const;

export function KeyHelp({ className = "" }: { className?: string }) {
  const mode = usePlay((s) => s.mode);
  const afloat = usePlay((s) => s.afloat);
  const aloft = usePlay((s) => s.aloft);
  const horse = useHorse();
  const steal = useCrime((s) => s.mark);
  const living = useLife((s) => s.living);
  const wet = useSwim((s) => s.wet);
  const all = living ? [...KEYS, ...LIVING] : KEYS;
  const base =
    horse === "none" || horse === "indoors"
      ? all
      : [
          ...all,
          [
            "H",
            horse === "riding"
              ? "get down"
              : horse === "near"
                ? "get on"
                : "call your horse",
          ] as const,
        ];
  const foe = useCrime((s) => s.foe);
  const armed = useArmed();
  const own =
    mode === "drive"
      ? DRIVING
      : mode === "fight"
        ? FIGHTING
        : afloat
          ? ROWING
          : aloft
            ? FLYING
            : null;
  // Within reach of someone, the row is for that.
  const near = foe ? base.filter(([k]) => BUSY.includes(k)) : base;
  const keys = own ?? [
    ...(wet ? base.filter(([k]) => k !== "Space") : near).map(([k, does]) =>
      wet && k === "Shift"
        ? (["Shift", "swim fast"] as const)
        : wet && does === "walk"
          ? ([k, "swim"] as const)
          : ([k, does] as const),
    ),
    ...(steal ? [["G", steal[0].toLowerCase() + steal.slice(1)] as const] : []),
    ...(foe
      ? [["X", `${armed ? "strike" : "punch"} ${foe} (hold: heavy)`] as const]
      : []),
    ...(foe && horse !== "riding" ? BRAWLING : []),
  ];
  return (
    <ul className={`flex flex-wrap gap-x-3 gap-y-1.5 ${className}`}>
      {keys.map(([key, does]) => (
        <li key={key} className="flex items-center gap-1.5">
          <Key>{key}</Key> {does}
        </li>
      ))}
    </ul>
  );
}

/**
 * One thing to do here. Hints that begin with their key ("E · Take a seat")
 * are buttons, so a click does what the key does.
 */
function Hint({ hint }: { hint: string }) {
  const [, key, text] = /^([ERJ]) · (.*)$/.exec(hint) ?? [null, null, hint];
  const shape =
    "rounded-full px-4 py-1.5 text-xs font-medium tracking-[0.02em]";
  if (!key)
    return (
      <span className={`${card} ${shape} self-center text-[var(--ink)]`}>
        {text}
      </span>
    );
  const press = () => {
    if (key === "J") SNATCH.press = true;
    else if (key === "E") INPUT.use = true;
    else INPUT.alt = true;
  };
  return (
    <button
      type="button"
      // Keep the focus off it, or the space bar would press it again.
      onMouseDown={(e) => e.preventDefault()}
      onClick={press}
      className={`${card} ${shape} pointer-events-auto flex items-center gap-2 text-[var(--ink)] transition-transform hover:border-[var(--terracotta)] active:scale-95`}
    >
      <Key>{key}</Key>
      {text}
    </button>
  );
}

/** What can be done where the player stands, below the figure. */
export default function Hints() {
  const hint = useCity((s) => s.walkHint);
  const alt = useCity((s) => s.walkAlt);
  const snatch = useCrime((s) => s.snatch);
  const talking = useGuide((g) => g.open);
  const dicing = usePlay((s) => s.mode === "table");
  const touch = useTouch();
  if ((!hint && !alt && !snatch) || talking || dicing) return null;
  // What can be done is on the buttons (TouchControls.tsx): only words are left.
  if (touch)
    return hint && !/^[ER] · /.test(hint) ? (
      <Line key={hint} rank="prompt" ms={3500}>
        {hint}
      </Line>
    ) : null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-24 flex flex-wrap justify-center gap-2 px-4">
      {snatch && <Hint hint={`J · ${snatch}`} />}
      {hint && <Hint hint={hint} />}
      {alt && <Hint hint={alt} />}
    </div>
  );
}
