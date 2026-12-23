"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { lifeActions, useLife } from "../life/store";
import { useCity } from "../state/store";
import { INPUT, releasePad, setTouch } from "../walk/input";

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
  const [running, setRunning] = useState(false);
  if (!ready || sheet) return null;

  return (
    <div className="pointer-events-none absolute inset-x-5 bottom-6 hidden select-none items-end justify-between [-webkit-touch-callout:none] touch:flex short:bottom-4">
      <Pad />
      <div className="flex items-end gap-3">
        {bread > 0 && (
          <button
            type="button"
            className={`${round} ${plain} size-14`}
            onClick={() => lifeActions.act({ type: "eat" })}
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
          onClick={() => {
            INPUT.run = !running;
            setRunning(!running);
          }}
        >
          RUN
          <span className="font-sans text-[0.6rem] font-normal opacity-80">
            {running ? "on" : "off"}
          </span>
        </button>
        <button
          type="button"
          className={`${round} ${plain} size-[4.5rem] text-[0.7rem]`}
          onPointerDown={() => {
            INPUT.jump = true;
          }}
        >
          JUMP
        </button>
      </div>
    </div>
  );
}
