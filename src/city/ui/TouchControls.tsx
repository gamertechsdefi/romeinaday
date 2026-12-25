"use client";

import {
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { DUEL } from "../arena/duel";
import { CRIME, useCrime } from "../crime/state";
import { useHomePanel } from "../homes/state";
import { lifeActions, useLife } from "../life/store";
import { usePlay } from "../play/state";
import { type HorseState, useHorse } from "../ride/horse";
import { useCity } from "../state/store";
import { useSwim } from "../swim/state";
import { INPUT, releasePad, setTouch } from "../walk/input";
import { useGuide } from "../xeus/guide";
import { useArmed } from "./Hints";

/** A thumb resting this near the middle of the pad (of its radius) stands still. */
const DEAD = 0.2;
/** How far the knob slides from the middle, as a share of the pad's radius. */
const REACH = 0.55;

/**
 * Touch play is on from the start where a finger is the main pointer, and
 * from the first touch elsewhere; a walking key turns it off (see Walker).
 */
function useTouchMode() {
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) setTouch(true);
    const down = (e: globalThis.PointerEvent) => {
      if (e.pointerType === "touch") setTouch(true);
    };
    window.addEventListener("pointerdown", down, true);
    return () => window.removeEventListener("pointerdown", down, true);
  }, []);
}

/** Press an arrow, or slide the thumb any way between them, to walk. */
function Pad() {
  const knob = useRef<HTMLDivElement>(null);
  const finger = useRef<number | null>(null);
  useEffect(() => releasePad, []);

  const show = (x: number, y: number) => {
    const k = knob.current;
    if (!k) return;
    k.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
  };
  const steer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const radius = r.width / 2;
    let x = (e.clientX - r.left - radius) / radius;
    let y = (e.clientY - r.top - radius) / radius;
    const far = Math.hypot(x, y);
    if (far > 1) {
      x /= far;
      y /= far;
    }
    const still = far < DEAD;
    INPUT.x = still ? 0 : x;
    INPUT.y = still ? 0 : -y;
    // The knob is as wide as the pad's radius times 0.8.
    show((x * REACH) / 0.8, (y * REACH) / 0.8);
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== finger.current) return;
    finger.current = null;
    releasePad();
    show(0, 0);
  };

  return (
    <div
      role="application"
      aria-label="Walk: press an arrow or slide your thumb"
      className="pointer-events-auto relative size-36 touch-none rounded-full border-2 border-[var(--card)]/70 bg-[rgba(43,33,24,0.42)] shadow-[0_3px_16px_rgba(43,33,24,0.35)] backdrop-blur-sm short:size-32"
      onPointerDown={(e) => {
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        steer(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === finger.current) steer(e);
      }}
      onLostPointerCapture={release}
    >
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 text-[var(--card)]"
        aria-hidden="true"
      >
        {[0, 90, 180, 270].map((a) => (
          <path
            key={a}
            d="M50 7 L58 18 L42 18 Z"
            transform={`rotate(${a} 50 50)`}
            fill="currentColor"
          />
        ))}
      </svg>
      <div
        ref={knob}
        className="absolute left-[30%] top-[30%] size-[40%] rounded-full border border-[var(--line)] bg-[var(--card)]/95 shadow-[0_2px_8px_rgba(43,33,24,0.45)]"
      />
    </div>
  );
}

const round =
  "pointer-events-auto flex touch-none flex-col items-center justify-center rounded-full border-2 font-[family-name:var(--display)] text-[0.62rem] font-bold tracking-[0.08em] shadow-[0_3px_12px_rgba(43,33,24,0.35)] backdrop-blur-sm transition-transform active:scale-95";
const plain =
  "border-[var(--card)]/70 bg-[rgba(43,33,24,0.55)] text-[var(--card)]";

/** The pad on the left, and whatever there is to press on the right. */
function Controls({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute inset-x-5 bottom-6 hidden select-none items-end justify-between [-webkit-touch-callout:none] touch:flex short:bottom-4">
      <Pad />
      <div className="relative flex items-end gap-3">{children}</div>
    </div>
  );
}

/** Pressed for as long as the finger is down. */
const hold = (set: (on: boolean) => void) => ({
  onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    set(true);
  },
  onLostPointerCapture: () => set(false),
});

/**
 * At the touch, not on a click: with a thumb already on the pad, the browser
 * makes no clicks of what a second finger does. (A click with no pointer is a
 * screen reader's.)
 */
const tap = (act: () => void) => ({
  onPointerDown: act,
  onClick: (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) act();
  },
});

const HORSE_DOES: Partial<Record<HorseState, string>> = {
  riding: "get down",
  near: "get on",
  away: "call",
};

/**
 * Playing with thumbs: a pad to walk on the left, run, jump and eat on the
 * right. Dragging anywhere else looks around, and a pinch zooms. Hidden by
 * CSS unless the page is played by touch.
 */
export default function TouchControls() {
  useTouchMode();
  const ready = useCity((s) => s.walking && s.walkReady && !s.landing);
  // An open panel has the bottom of the screen.
  const sheet = useCity(
    (s) => s.selected !== null || s.person !== null || s.economyOpen,
  );
  const bread = useLife((s) => (s.living && s.life ? s.life.bread : 0));
  const horse = HORSE_DOES[useHorse()];
  const steal = useCrime((s) => s.mark);
  const foe = useCrime((s) => s.foe);
  const armed = useArmed();
  const [hurry, setHurry] = useState(INPUT.hurry);
  const [dash, setDash] = useState(INPUT.dash);
  const wet = useSwim((s) => s.wet);
  const talking = useGuide((g) => g.open);
  const mode = usePlay((s) => s.mode);
  const afloat = usePlay((s) => s.afloat);
  const aloft = usePlay((s) => s.aloft);
  const indoors = useHomePanel();
  const water = wet || afloat;
  const running = water ? dash : hurry;
  if (!ready || sheet || talking || mode === "table" || indoors) return null;

  if (aloft)
    return (
      <Controls>
        <div className="flex flex-col gap-3 short:flex-row-reverse">
          {([1, -1] as const).map((way) => (
            <button
              key={way}
              type="button"
              aria-label={
                way > 0 ? "Rise: keep it pressed" : "Come down: keep it pressed"
              }
              className={`${round} size-20 border-[var(--card)] text-sm text-[var(--card)] ${way > 0 ? "bg-[rgba(181,83,44,0.92)]" : "bg-[rgba(47,84,112,0.92)]"}`}
              {...hold((on) => {
                INPUT.lift = on ? way : 0;
              })}
            >
              {way > 0 ? "UP" : "DOWN"}
              <span className="font-sans text-[0.6rem] font-normal opacity-85">
                {way > 0 ? "burner" : "vent"}
              </span>
            </button>
          ))}
        </div>
      </Controls>
    );

  if (mode === "drive")
    return (
      <Controls>
        <button
          type="button"
          aria-label="Whip the horses on: keep it pressed"
          className={`${round} size-24 border-[var(--card)] bg-[rgba(60,20,16,0.85)] text-base text-[var(--card)] short:size-20`}
          {...hold((on) => {
            INPUT.run = on;
          })}
        >
          WHIP
          <span className="font-sans text-[0.62rem] font-normal opacity-85">
            keep pressed
          </span>
        </button>
      </Controls>
    );
  if (mode === "fight")
    return (
      <Controls>
        <button
          type="button"
          aria-label="Raise your shield"
          className={`${round} size-20 border-[var(--card)] bg-[rgba(47,84,112,0.92)] text-xs text-[var(--card)]`}
          {...tap(() => {
            DUEL.guard = true;
          })}
        >
          SHIELD
        </button>
        <button
          type="button"
          aria-label="Strike"
          className={`${round} mb-6 size-20 border-[var(--card)] bg-[rgba(142,47,37,0.92)] text-xs text-[var(--card)]`}
          {...tap(() => {
            DUEL.strike = true;
          })}
        >
          STRIKE
        </button>
      </Controls>
    );

  return (
    <Controls>
      {foe && (
        <button
          type="button"
          aria-label={`${armed ? "Strike" : "Punch"} ${foe}`}
          className={`${round} absolute bottom-full right-[5.25rem] mb-[6rem] size-[4.5rem] border-[var(--card)] bg-[rgba(60,20,16,0.9)] text-[var(--card)] short:bottom-0 short:right-full short:mb-0 short:mr-[9rem] short:size-14`}
          {...tap(() => {
            CRIME.hit = true;
          })}
        >
          {armed ? "STRIKE" : "PUNCH"}
          <span className="max-w-[3.6rem] truncate short:max-w-[2.7rem] font-sans text-[0.6rem] font-normal opacity-90">
            {foe}
          </span>
        </button>
      )}
      {steal && (
        <button
          type="button"
          aria-label={steal}
          className={`${round} absolute bottom-full right-[5.25rem] mb-3 size-[4.5rem] border-[var(--card)] bg-[rgba(142,47,37,0.85)] text-[var(--card)] short:bottom-0 short:right-full short:mb-0 short:mr-[4.75rem] short:size-14`}
          {...tap(() => {
            CRIME.press = true;
          })}
        >
          {steal.startsWith("Take")
            ? "TAKE"
            : steal.startsWith("Rob")
              ? "ROB"
              : "STEAL"}
          <span className="max-w-[3.6rem] truncate short:max-w-[2.7rem] font-sans text-[0.6rem] font-normal opacity-90">
            {steal.startsWith("Take")
              ? "it back"
              : steal.startsWith("Rob")
                ? steal.slice(4)
                : "a purse"}
          </span>
        </button>
      )}
      {horse && (
        <button
          type="button"
          className={`${round} ${plain} absolute bottom-full right-0 mb-3 size-[4.5rem] short:bottom-0 short:right-full short:mb-0 short:mr-3 short:size-14`}
          {...tap(() => {
            INPUT.horse = true;
          })}
        >
          HORSE
          <span className="font-sans text-[0.6rem] font-normal opacity-80">
            {horse}
          </span>
        </button>
      )}
      {bread > 0 && (
        <button
          type="button"
          className={`${round} ${plain} size-14`}
          {...tap(() => lifeActions.act({ type: "eat" }))}
        >
          EAT
          <span className="font-sans text-[0.6rem] font-normal opacity-80">
            {bread} left
          </span>
        </button>
      )}
      <button
        type="button"
        aria-pressed={running}
        className={`${round} size-14 ${
          running
            ? "border-[var(--card)] bg-[var(--terracotta)] text-[var(--card)]"
            : plain
        }`}
        {...tap(() => {
          if (water) {
            INPUT.dash = !dash;
            setDash(!dash);
          } else {
            INPUT.hurry = !hurry;
            setHurry(!hurry);
          }
        })}
      >
        {water ? "FAST" : "RUN"}
        <span className="font-sans text-[0.6rem] font-normal opacity-80">
          {running ? "on" : "off"}
        </span>
      </button>
      <button
        type="button"
        className={`${round} ${plain} size-[4.5rem] text-[0.7rem] ${water ? "invisible" : ""}`}
        {...tap(() => {
          INPUT.jump = true;
        })}
      >
        JUMP
      </button>
    </Controls>
  );
}
